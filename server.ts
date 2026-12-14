import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  addToBasket,
  clearBasket,
  createFilamentProfile,
  deleteBasketItem,
  deleteFavoriteByModelId,
  deleteFilamentProfile,
  getCacheStats,
  getCostConfig,
  listBasket,
  listFavorites,
  listFilamentProfiles,
  updateBasketQuantity,
  updateCostConfig,
  updateFilamentProfile,
  upsertFavorite,
} from './server/db.ts';
import {
  fetchModelDetail,
  isAllowedExternalImageUrl,
  MAKERWORLD_CATEGORIES,
  searchMakerWorldModels,
} from './server/makerworld.ts';
import { calculatePrintCost } from './src/lib/costEngine.ts';
import type { CostConfig, ModelFilament } from './src/lib/types.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // =========================================================================
  // Open REST API (/api/v1/*)
  // =========================================================================

  app.get('/api/v1/health', (_req, res) => {
    const stats = getCacheStats();
    res.json({
      ok: true,
      service: 'MakerMetre API',
      version: '1.0',
      sqliteCachedModels: stats.cachedModels,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/v1/categories', (_req, res) => {
    res.json({
      categories: MAKERWORLD_CATEGORIES,
      printers: ['A1', 'A1 mini', 'P1S', 'P1P', 'X1C', 'X1E', 'H2D'],
      nozzles: [0.2, 0.4, 0.6, 0.8],
      sorts: [
        { id: 'hotScore', label: 'Popüler / Trend', remote: true },
        { id: 'downloadCount', label: 'En Çok İndirilen', remote: true },
        { id: 'printCount', label: 'En Çok Basılan', remote: true },
        { id: 'likeCount', label: 'En Çok Beğenilen', remote: true },
        { id: 'createTime', label: 'En Yeni Modeller', remote: true },
        { id: 'cost_asc', label: 'Maliyet: En Ucuz', remote: false },
        { id: 'cost_desc', label: 'Maliyet: En Pahalı', remote: false },
        { id: 'weight_asc', label: 'Gramaj: En Hafif', remote: false },
        { id: 'weight_desc', label: 'Gramaj: En Ağır', remote: false },
        { id: 'time_asc', label: 'Süre: En Hızlı Baskı', remote: false },
      ],
    });
  });

  // Live MakerWorld search + filament weight hydration + live cost calculation
  app.get('/api/v1/search', async (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const category = typeof req.query.category === 'string' ? req.query.category : '';
      const sort = typeof req.query.sort === 'string' ? req.query.sort : 'hotScore';
      const remoteOrderBy =
        sort === 'hotScore' ||
        sort === 'downloadCount' ||
        sort === 'likeCount' ||
        sort === 'createTime' ||
        sort === 'printCount' ||
        sort === 'score'
          ? sort
          : typeof req.query.orderBy === 'string'
            ? req.query.orderBy
            : 'hotScore';

      const limit = Math.min(28, Math.max(1, Number(req.query.limit) || 16));
      const offset = Math.max(0, Number(req.query.offset) || 0);
      const hydrate = req.query.hydrate !== 'false';

      const printerFilter = typeof req.query.printer === 'string' ? req.query.printer.trim().toLowerCase() : '';
      const nozzleFilter = req.query.nozzle ? Number(req.query.nozzle) : null;
      const multicolor = typeof req.query.multicolor === 'string' ? req.query.multicolor : 'all';
      const maxGrams = req.query.maxGrams ? Number(req.query.maxGrams) : null;
      const maxMinutes = req.query.maxMinutes ? Number(req.query.maxMinutes) : null;
      const maxCost = req.query.maxCost ? Number(req.query.maxCost) : null;
      const printableOnly = req.query.printableOnly === 'true';

      const { total, models, source } = await searchMakerWorldModels({
        q,
        category,
        orderBy: remoteOrderBy,
        limit,
        offset,
        hydrate,
      });

      const config = getCostConfig();
      const profiles = listFilamentProfiles();

      let enriched = models.map((model) => {
        const cost = calculatePrintCost({
          weightG: model.weightG,
          printSeconds: model.printSeconds,
          filaments: model.filaments,
          config,
          profiles,
        });
        return { ...model, cost };
      });

      // Apply local rich filters
      if (printableOnly) {
        enriched = enriched.filter((m) => m.isPrintable && m.weightG > 0);
      }
      if (printerFilter) {
        enriched = enriched.filter((m) =>
          m.printerModels.some((pm) => pm.toLowerCase().includes(printerFilter))
        );
      }
      if (nozzleFilter && Number.isFinite(nozzleFilter)) {
        enriched = enriched.filter((m) =>
          m.nozzleDiameters.some((n) => Math.abs(n - nozzleFilter) < 0.05)
        );
      }
      if (multicolor === 'multi') {
        enriched = enriched.filter((m) => m.filamentCount > 1);
      } else if (multicolor === 'single') {
        enriched = enriched.filter((m) => m.filamentCount <= 1);
      }
      if (maxGrams && Number.isFinite(maxGrams) && maxGrams > 0) {
        enriched = enriched.filter((m) => m.weightG > 0 && m.weightG <= maxGrams);
      }
      if (maxMinutes && Number.isFinite(maxMinutes) && maxMinutes > 0) {
        enriched = enriched.filter(
          (m) => m.printSeconds > 0 && m.printSeconds / 60 <= maxMinutes
        );
      }
      if (maxCost && Number.isFinite(maxCost) && maxCost > 0) {
        enriched = enriched.filter(
          (m) => m.cost.productionCostDisplay > 0 && m.cost.productionCostDisplay <= maxCost
        );
      }

      // Apply local cost / weight / time sorts
      if (sort === 'cost_asc') {
        enriched.sort((a, b) => (a.cost.productionCostTry || 1e9) - (b.cost.productionCostTry || 1e9));
      } else if (sort === 'cost_desc') {
        enriched.sort((a, b) => b.cost.productionCostTry - a.cost.productionCostTry);
      } else if (sort === 'weight_asc') {
        enriched.sort((a, b) => (a.weightG || 1e9) - (b.weightG || 1e9));
      } else if (sort === 'weight_desc') {
        enriched.sort((a, b) => b.weightG - a.weightG);
      } else if (sort === 'time_asc') {
        enriched.sort((a, b) => (a.printSeconds || 1e9) - (b.printSeconds || 1e9));
      }

      res.json({
        total,
        returned: enriched.length,
        offset,
        limit,
        source,
        currency: config.currency,
        hits: enriched,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Arama sırasında hata oluştu.';
      res.status(502).json({ error: msg });
    }
  });

  // Single model detail + all print profiles + gallery + cost
  app.get('/api/v1/models/:id', async (req, res) => {
    try {
      const modelId = Number(req.params.id);
      if (!Number.isInteger(modelId) || modelId <= 0) {
        res.status(400).json({ error: 'Geçersiz model ID.' });
        return;
      }
      const model = await fetchModelDetail(modelId);
      const config = getCostConfig();
      const profiles = listFilamentProfiles();
      const requestedProfileId = req.query.profileId ? Number(req.query.profileId) : null;
      const selectedProfile =
        (requestedProfileId ? model.profiles.find((p) => p.id === requestedProfileId) : null) ??
        model.profiles.find((p) => p.id === model.defaultProfileId) ??
        model.profiles[0];

      const cost = calculatePrintCost({
        weightG: selectedProfile?.weightG ?? model.weightG,
        printSeconds: selectedProfile?.printSeconds ?? model.printSeconds,
        filaments: selectedProfile?.filaments ?? model.filaments,
        config,
        profiles,
      });

      res.json({ ...model, cost });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Model bilgisi alınamadı.';
      res.status(502).json({ error: msg });
    }
  });

  // Programmatic full cost calculation endpoint
  app.post('/api/v1/calculate', (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const weightG = Math.max(0, Number(body.weightG ?? 0));
      const printSeconds =
        body.printSeconds !== undefined
          ? Math.max(0, Number(body.printSeconds))
          : Math.max(0, Number(body.printMinutes ?? 0) * 60);
      const quantity = Math.max(1, Math.min(9999, Math.floor(Number(body.quantity ?? 1))));
      const filaments = Array.isArray(body.filaments)
        ? (body.filaments as ModelFilament[])
        : undefined;

      const baseConfig = getCostConfig();
      const overrides = (body.configOverrides ?? {}) as Partial<CostConfig>;
      const mergedConfig: CostConfig = {
        ...baseConfig,
        ...overrides,
      };
      const profiles = listFilamentProfiles();

      // Optional single pricePerKgTry override for quick API scripting
      const customProfiles =
        typeof body.pricePerKgTry === 'number' && Number.isFinite(body.pricePerKgTry)
          ? [
              {
                id: 999999,
                name: 'API Özel Fiyat',
                material: 'PLA',
                brand: 'API',
                colorHex: '#00AE42',
                pricePerKgTry: Math.max(0, body.pricePerKgTry),
                spoolWeightG: 1000,
                isDefault: true,
              },
            ]
          : profiles;

      const cost = calculatePrintCost({
        weightG,
        printSeconds,
        filaments,
        config:
          typeof body.pricePerKgTry === 'number'
            ? { ...mergedConfig, activeProfileId: 999999, autoMatchMaterial: false }
            : mergedConfig,
        profiles: customProfiles,
        quantity,
      });

      res.json({
        input: { weightG, printSeconds, quantity },
        cost,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Hesaplama hatası.';
      res.status(400).json({ error: msg });
    }
  });

  // Cost config CRUD
  app.get('/api/v1/config', (_req, res) => {
    res.json(getCostConfig());
  });

  app.put('/api/v1/config', (req, res) => {
    try {
      const updated = updateCostConfig((req.body ?? {}) as Partial<CostConfig>);
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Ayarlar güncellenemedi.' });
    }
  });

  // Filament profiles CRUD
  app.get('/api/v1/profiles', (_req, res) => {
    res.json({ profiles: listFilamentProfiles() });
  });

  app.post('/api/v1/profiles', (req, res) => {
    try {
      const created = createFilamentProfile(req.body ?? {});
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Profil oluşturulamadı.' });
    }
  });

  app.put('/api/v1/profiles/:id', (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Geçersiz profil ID.' });
        return;
      }
      const updated = updateFilamentProfile(id, req.body ?? {});
      if (!updated) {
        res.status(404).json({ error: 'Profil bulunamadı.' });
        return;
      }
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Profil güncellenemedi.' });
    }
  });

  app.delete('/api/v1/profiles/:id', (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Geçersiz profil ID.' });
        return;
      }
      const deleted = deleteFilamentProfile(id);
      if (!deleted) {
        res.status(404).json({ error: 'Profil bulunamadı.' });
        return;
      }
      res.json({ deleted: true, id });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Profil silinemedi.' });
    }
  });

  // Favorites CRUD
  app.get('/api/v1/favorites', (_req, res) => {
    res.json({ favorites: listFavorites() });
  });

  app.post('/api/v1/favorites', (req, res) => {
    try {
      const saved = upsertFavorite(req.body ?? {});
      res.status(201).json(saved);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Favori eklenemedi.' });
    }
  });

  app.delete('/api/v1/favorites/:modelId', (req, res) => {
    const modelId = Number(req.params.modelId);
    if (!Number.isInteger(modelId) || modelId <= 0) {
      res.status(400).json({ error: 'Geçersiz model ID.' });
      return;
    }
    deleteFavoriteByModelId(modelId);
    res.json({ deleted: true, modelId });
  });

  // Print basket CRUD
  app.get('/api/v1/basket', (_req, res) => {
    res.json({ items: listBasket() });
  });

  app.post('/api/v1/basket', (req, res) => {
    try {
      const item = addToBasket(req.body ?? {});
      res.status(201).json(item);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Sepete eklenemedi.' });
    }
  });

  app.put('/api/v1/basket/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Geçersiz sepet öğesi ID.' });
      return;
    }
    const updated = updateBasketQuantity(id, Number(req.body?.quantity ?? 1));
    if (!updated) {
      res.status(404).json({ error: 'Sepet öğesi bulunamadı.' });
      return;
    }
    res.json(updated);
  });

  app.delete('/api/v1/basket/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Geçersiz sepet öğesi ID.' });
      return;
    }
    deleteBasketItem(id);
    res.json({ deleted: true, id });
  });

  app.delete('/api/v1/basket', (_req, res) => {
    clearBasket();
    res.json({ cleared: true });
  });

  // Allowlisted image proxy (SSRF-safe) for reliable MakerWorld CDN rendering
  app.get('/api/v1/image-proxy', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const parsed = isAllowedExternalImageUrl(rawUrl);
    if (!parsed) {
      res.status(400).json({ error: 'İzin verilmeyen görsel adresi.' });
      return;
    }
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const upstream = await fetch(parsed.toString(), {
        headers: {
          'user-agent': 'Mozilla/5.0',
          referer: 'https://makerworld.com/',
        },
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!upstream.ok) {
        res.status(502).end();
        return;
      }
      const rawCt = (upstream.headers.get('content-type') || '').toLowerCase();
      const buffer = Buffer.from(await upstream.arrayBuffer());
      let resolvedType = '';
      if (buffer.length >= 4) {
        if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
          resolvedType = 'image/jpeg';
        } else if (
          buffer[0] === 0x89 &&
          buffer[1] === 0x50 &&
          buffer[2] === 0x4e &&
          buffer[3] === 0x47
        ) {
          resolvedType = 'image/png';
        } else if (
          buffer[0] === 0x47 &&
          buffer[1] === 0x49 &&
          buffer[2] === 0x46 &&
          buffer[3] === 0x38
        ) {
          resolvedType = 'image/gif';
        } else if (
          buffer.length >= 12 &&
          buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
          buffer.subarray(8, 12).toString('ascii') === 'WEBP'
        ) {
          resolvedType = 'image/webp';
        }
      }
      if (!resolvedType) {
        if (rawCt.startsWith('image/') && !rawCt.includes('svg')) {
          resolvedType = rawCt.split(';')[0];
        } else {
          res.status(400).end();
          return;
        }
      }
      res.setHeader('Content-Type', resolvedType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(buffer);
    } catch {
      res.status(502).end();
    }
  });

  // =========================================================================
  // Frontend Mounting (Vite dev middleware or built dist/)
  // =========================================================================
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MakerMetre sunucusu http://0.0.0.0:${PORT} adresinde çalışıyor`);
  });
}

startServer().catch((err) => {
  console.error('Sunucu başlatma hatası:', err);
  process.exit(1);
});
