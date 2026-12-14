/**
 * MakerMetre — Cloudflare Worker Backend
 * Deploy via Cloudflare Dashboard (Paste & Deploy) or `npx wrangler deploy`
 *
 * Endpoints:
 *   GET /api/v1/health
 *   GET /api/v1/categories
 *   GET /api/v1/search?q=...&category=...&orderBy=...&limit=...&offset=...
 *   GET /api/v1/models/:id
 *   GET /api/v1/image-proxy?url=...
 */

const BAMBU_API_BASE = 'https://api.bambulab.com/v1';

const COMMON_HEADERS = {
  accept: 'application/json',
  'accept-language': 'en-US,en;q=0.9',
  'user-agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  origin: 'https://makerworld.com',
  referer: 'https://makerworld.com/en/search/models',
};

const ALLOWED_IMAGE_HOSTS = new Set([
  'makerworld.bblmw.com',
  'public-cdn.bblmw.com',
  'cdn.bblmw.com',
]);

const MAKERWORLD_CATEGORIES = [
  { id: '', label: 'Tümü' },
  { id: '701', label: 'Düzenleyici & Ev' },
  { id: '601', label: 'Alet & Hobi' },
  { id: '301', label: 'Oyun & Oyuncak' },
  { id: '401', label: 'Ev Dekoru' },
  { id: '201', label: 'Teknoloji & Aksesuar' },
  { id: '101', label: 'Sanat & Heykel' },
  { id: '501', label: 'Moda & Takı' },
  { id: '801', label: '3D Yazıcı Parçaları' },
  { id: '901', label: 'Eğitim & Bilim' },
];

const ORDER_BY_MAP = {
  hotScore: 'hotScore',
  downloadCount: 'downloadCount',
  likeCount: 'likeCount',
  createTime: 'createTime',
  printCount: 'printCount',
  score: 'score',
};

function corsHeaders(extra = {}) {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept, X-Proxy-Secret',
    'Access-Control-Max-Age': '86400',
    ...extra,
  };
}

function timingSafeMatch(a, b) {
  const enc = new TextEncoder();
  const bufA = enc.encode(String(a || ''));
  const bufB = enc.encode(String(b || ''));
  const len = Math.max(bufA.length, bufB.length);
  let diff = bufA.length ^ bufB.length;
  for (let i = 0; i < len; i++) {
    diff |= (bufA[i] || 0) ^ (bufB[i] || 0);
  }
  return diff === 0;
}

function checkProxySecret(request, env, allowQueryParam = false) {
  const expected = typeof env?.PROXY_SECRET === 'string' ? env.PROXY_SECRET.trim() : '';
  if (!expected) {
    return { protected: false, valid: true };
  }
  let provided = (request.headers.get('X-Proxy-Secret') || '').trim();
  if (!provided && allowQueryParam) {
    const url = new URL(request.url);
    provided = (url.searchParams.get('secret') || '').trim();
  }
  return {
    protected: true,
    valid: Boolean(provided) && timingSafeMatch(provided, expected),
  };
}

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: corsHeaders({
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    }),
  });
}

function isAllowedExternalImageUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    if (!ALLOWED_IMAGE_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    return parsed;
  } catch {
    return null;
  }
}

function sanitizeImageUrl(url) {
  if (typeof url !== 'string' || !url.trim()) return '';
  const trimmed = url.trim();
  return isAllowedExternalImageUrl(trimmed) ? trimmed : '';
}

function decodeHtmlEntities(text) {
  return text
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const cp = Number.parseInt(hex, 16);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const cp = Number.parseInt(dec, 10);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&hellip;/gi, '…')
    .replace(/&amp;/gi, '&');
}

function parseFilamentsFromRaw(rawList) {
  if (!Array.isArray(rawList)) return [];
  const result = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const usedG = Number(item.usedG ?? item.used_g ?? 0);
    const usedM = Number(item.usedM ?? item.used_m ?? 0);
    const type = String(item.type ?? 'PLA').trim() || 'PLA';
    const rawColor = String(item.color ?? '#00AE42').trim();
    const color = /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(rawColor)
      ? rawColor.slice(0, 7)
      : '#00AE42';
    if (usedG > 0 || usedM > 0) {
      result.push({
        type,
        color,
        usedG: Number.isFinite(usedG) ? Number(usedG.toFixed(1)) : 0,
        usedM: Number.isFinite(usedM) ? Number(usedM.toFixed(2)) : 0,
      });
    }
  }
  return result;
}

function parseProfile(inst) {
  const ext = inst.extention ?? inst.extension ?? {};
  const modelInfo = ext.modelInfo ?? {};
  const compatibility = modelInfo.compatibility ?? {};

  const rawPlates = Array.isArray(modelInfo.plates) ? modelInfo.plates : [];
  const plates = rawPlates.map((p, idx) => {
    const pObj = p ?? {};
    const thumbObj = pObj.thumbnail ?? {};
    return {
      index: Number(pObj.index ?? idx + 1),
      name: String(pObj.name || `Plaka ${idx + 1}`),
      weightG: Math.max(0, Number(pObj.weight ?? 0)),
      printSeconds: Math.max(0, Math.floor(Number(pObj.prediction ?? 0))),
      thumbnail: sanitizeImageUrl(thumbObj.url),
      filaments: parseFilamentsFromRaw(pObj.filaments),
    };
  });

  let filaments = parseFilamentsFromRaw(inst.instanceFilaments);
  if (filaments.length === 0) {
    filaments = parseFilamentsFromRaw(modelInfo.filaments);
  }
  if (filaments.length === 0 && plates.length > 0) {
    const byKey = new Map();
    for (const plate of plates) {
      for (const f of plate.filaments) {
        const key = `${f.type}::${f.color}`;
        const prev = byKey.get(key);
        if (prev) {
          prev.usedG = Number((prev.usedG + f.usedG).toFixed(1));
          prev.usedM = Number((prev.usedM + f.usedM).toFixed(2));
        } else {
          byKey.set(key, { ...f });
        }
      }
    }
    filaments = Array.from(byKey.values());
  }

  let weightG = Math.max(0, Number(inst.weight ?? 0));
  if (weightG <= 0 && plates.length > 0) {
    weightG = plates.reduce((acc, p) => acc + p.weightG, 0);
  }
  if (weightG <= 0 && filaments.length > 0) {
    weightG = filaments.reduce((acc, f) => acc + f.usedG, 0);
  }

  let printSeconds = Math.max(0, Math.floor(Number(inst.prediction ?? 0)));
  if (printSeconds <= 0 && plates.length > 0) {
    printSeconds = plates.reduce((acc, p) => acc + p.printSeconds, 0);
  }

  const nozzleRaw = Number(compatibility.nozzleDiameter ?? 0.4);
  const nozzleDiameter = Number.isFinite(nozzleRaw) && nozzleRaw > 0 ? nozzleRaw : 0.4;
  const printerModel = String(
    compatibility.devProductName || compatibility.devModelName || 'Bambu Lab'
  ).trim();

  return {
    id: Number(inst.id ?? 0),
    title: String(inst.title || 'Varsayılan Baskı Profili'),
    weightG: Number(weightG.toFixed(1)),
    printSeconds,
    cover: sanitizeImageUrl(inst.cover),
    nozzleDiameter,
    printerModel,
    filaments,
    plates,
    downloadCount: Number(inst.downloadCount ?? 0),
    printCount: Number(inst.printCount ?? 0),
    score: Number(inst.score ?? 0),
  };
}

function buildMakerModelFromDetail(detail, fallbackHit) {
  const id = Number(detail.id ?? fallbackHit?.id ?? 0);
  const slug = String(detail.slug ?? fallbackHit?.slug ?? '').replace(/[^a-zA-Z0-9-_]/g, '');
  const title = String(detail.title || detail.titleTranslated || fallbackHit?.title || `Model #${id}`);
  const cover = sanitizeImageUrl(detail.coverUrl ?? detail.cover ?? fallbackHit?.cover);

  const designExt = detail.designExtension ?? {};
  const designPictures = Array.isArray(designExt.design_pictures) ? designExt.design_pictures : [];

  const gallerySet = new Set();
  if (cover) gallerySet.add(cover);
  for (const pic of designPictures) {
    if (pic && typeof pic === 'object') {
      const url = sanitizeImageUrl(pic.url);
      if (url) gallerySet.add(url);
    }
  }

  const rawInstances = Array.isArray(detail.instances) ? detail.instances : [];
  const profiles = rawInstances
    .filter((i) => Boolean(i && typeof i === 'object'))
    .map(parseProfile);

  for (const prof of profiles.slice(0, 4)) {
    if (prof.cover) gallerySet.add(prof.cover);
  }

  const defaultInstanceId = Number(detail.defaultInstanceId ?? 0);
  const primaryProfile =
    profiles.find((p) => p.id === defaultInstanceId) ??
    profiles.find((p) => p.weightG > 0) ??
    profiles[0];

  const materialsSet = new Set();
  const colorsSet = new Set();
  const printersSet = new Set();
  const nozzlesSet = new Set();

  if (primaryProfile) {
    for (const f of primaryProfile.filaments) {
      if (f.type) materialsSet.add(f.type.toUpperCase());
      if (f.color) colorsSet.add(f.color);
    }
  }
  for (const p of profiles) {
    if (p.printerModel) printersSet.add(p.printerModel);
    if (p.nozzleDiameter > 0) nozzlesSet.add(p.nozzleDiameter);
  }

  const creatorRaw = detail.designCreator ?? fallbackHit?.designCreator ?? {};
  const tagsRaw = Array.isArray(detail.tags)
    ? detail.tags
    : Array.isArray(fallbackHit?.tags)
      ? fallbackHit.tags
      : [];

  const rawSummary = String(detail.summary ?? detail.summaryTranslated ?? '');
  const summaryPlain = decodeHtmlEntities(
    rawSummary
      .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '')
      .replace(/<a\s+[^>]*href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_m, href, inner) => {
        const label = inner.replace(/<[^>]+>/g, '').trim();
        if (!label || label === href || label.includes(href)) {
          return ` ${href} `;
        }
        return ` ${label} (${href}) `;
      })
      .replace(/<li[^>]*>/gi, '\n• ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|h[1-6]|tr|blockquote|ul|ol)>/gi, '\n\n')
      .replace(/<hr\s*\/?>/gi, '\n\n')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 20000);

  const dedupedTags = [];
  const seenTagLower = new Set();
  for (const t of tagsRaw) {
    const clean = String(t).trim();
    const lower = clean.toLowerCase();
    if (clean && !seenTagLower.has(lower)) {
      seenTagLower.add(lower);
      dedupedTags.push(clean);
    }
  }

  return {
    id,
    title,
    slug,
    url: `https://makerworld.com/en/models/${id}${slug ? `-${slug}` : ''}`,
    cover,
    gallery: Array.from(gallerySet).slice(0, 12),
    summary: summaryPlain,
    tags: dedupedTags.slice(0, 10),
    license: String(detail.license ?? fallbackHit?.license ?? 'Standard'),
    createTime: String(detail.createTime ?? fallbackHit?.createTime ?? ''),
    likeCount: Number(detail.likeCount ?? fallbackHit?.likeCount ?? 0),
    downloadCount: Number(detail.downloadCount ?? fallbackHit?.downloadCount ?? 0),
    printCount: Number(detail.printCount ?? fallbackHit?.printCount ?? 0),
    collectionCount: Number(detail.collectionCount ?? fallbackHit?.collectionCount ?? 0),
    commentCount: Number(detail.commentCount ?? fallbackHit?.commentCount ?? 0),
    boostCount: Number(fallbackHit?.boostCnt ?? 0),
    isPrintable: Boolean(detail.isPrintable ?? fallbackHit?.is_printable ?? profiles.length > 0),
    isOfficial: Boolean(detail.isOfficial ?? fallbackHit?.is_official ?? false),
    isExclusive: Boolean(detail.isExclusive ?? fallbackHit?.isExclusive ?? false),
    creator: {
      name: String(creatorRaw.name || 'Tasarımcı'),
      handle: String(creatorRaw.handle || ''),
      avatar: sanitizeImageUrl(creatorRaw.avatar),
      certificated: Boolean(creatorRaw.certificated),
    },
    defaultProfileId: primaryProfile?.id ?? null,
    weightG: primaryProfile?.weightG ?? 0,
    printSeconds: primaryProfile?.printSeconds ?? 0,
    plateCount: primaryProfile?.plates.length || (primaryProfile ? 1 : 0),
    filamentCount:
      primaryProfile?.filaments.length || (primaryProfile && primaryProfile.weightG > 0 ? 1 : 0),
    materials: materialsSet.size > 0 ? Array.from(materialsSet) : ['PLA'],
    colors: colorsSet.size > 0 ? Array.from(colorsSet) : ['#00AE42'],
    printerModels: Array.from(printersSet),
    nozzleDiameters: Array.from(nozzlesSet),
    filaments: primaryProfile?.filaments ?? [],
    profiles,
    hydrated: true,
  };
}

function buildSkeletonModelFromHit(hit) {
  const id = Number(hit.id ?? 0);
  const slug = String(hit.slug ?? '').replace(/[^a-zA-Z0-9-_]/g, '');
  const cover = sanitizeImageUrl(hit.cover);
  const creatorRaw = hit.designCreator ?? {};
  const tagsRaw = Array.isArray(hit.tags) ? hit.tags : [];

  return {
    id,
    title: String(hit.title || hit.titleTranslated || `Model #${id}`),
    slug,
    url: `https://makerworld.com/en/models/${id}${slug ? `-${slug}` : ''}`,
    cover,
    gallery: cover ? [cover] : [],
    summary: '',
    tags: tagsRaw.map((t) => String(t)).slice(0, 8),
    license: String(hit.license ?? 'Standard'),
    createTime: String(hit.createTime ?? ''),
    likeCount: Number(hit.likeCount ?? 0),
    downloadCount: Number(hit.downloadCount ?? 0),
    printCount: Number(hit.printCount ?? 0),
    collectionCount: Number(hit.collectionCount ?? 0),
    commentCount: Number(hit.commentCount ?? 0),
    boostCount: Number(hit.boostCnt ?? 0),
    isPrintable: Boolean(hit.is_printable ?? true),
    isOfficial: Boolean(hit.is_official ?? false),
    isExclusive: Boolean(hit.isExclusive ?? false),
    creator: {
      name: String(creatorRaw.name || 'Tasarımcı'),
      handle: String(creatorRaw.handle || ''),
      avatar: sanitizeImageUrl(creatorRaw.avatar),
      certificated: Boolean(creatorRaw.certificated),
    },
    defaultProfileId: null,
    weightG: 0,
    printSeconds: 0,
    plateCount: 0,
    filamentCount: 0,
    materials: ['PLA'],
    colors: ['#00AE42'],
    printerModels: [],
    nozzleDiameters: [],
    filaments: [],
    profiles: [],
    hydrated: false,
  };
}

async function fetchModelDetailWithEdgeCache(modelId, fallbackHit, ctx) {
  const cache = caches.default;
  const cacheKey = new Request(`https://makermetre-edge-cache.internal/v3/model/${modelId}`);
  const cachedResp = await cache.match(cacheKey);
  if (cachedResp) {
    try {
      return await cachedResp.json();
    } catch {
      // fall through
    }
  }

  const url = `${BAMBU_API_BASE}/design-service/design/${encodeURIComponent(String(modelId))}?handle=en`;
  const resp = await fetch(url, { headers: COMMON_HEADERS });
  if (!resp.ok) {
    throw new Error(`MakerWorld detail HTTP ${resp.status}`);
  }
  const detail = await resp.json();
  const model = buildMakerModelFromDetail(detail, fallbackHit);

  const toCache = new Response(JSON.stringify(model), {
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=21600',
    },
  });
  ctx.waitUntil(cache.put(cacheKey, toCache));
  return model;
}

async function mapWithConcurrency(items, concurrency, worker) {
  const results = new Array(items.length);
  let nextIndex = 0;
  async function runWorker() {
    while (nextIndex < items.length) {
      const idx = nextIndex++;
      results[idx] = await worker(items[idx]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => runWorker()));
  return results;
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, '') || '/';

    const isImageProxy = pathname === '/api/v1/image-proxy';
    const auth = checkProxySecret(request, env, isImageProxy);
    if (!auth.valid) {
      return jsonResponse(
        {
          ok: false,
          authProtected: true,
          authValid: false,
          error: 'Geçersiz veya eksik X-Proxy-Secret şifresi.',
        },
        401
      );
    }

    if (pathname === '/' || pathname === '/api/v1/health') {
      return jsonResponse({
        ok: true,
        service: 'MakerMetre Cloudflare Worker',
        version: '1.1',
        runtime: 'cloudflare-workers',
        authProtected: auth.protected,
        authValid: true,
        timestamp: new Date().toISOString(),
      });
    }

    if (pathname === '/api/v1/categories') {
      return jsonResponse({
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
    }

    if (pathname === '/api/v1/search') {
      try {
        const q = url.searchParams.get('q') || '';
        const category = url.searchParams.get('category') || '';
        const sort = url.searchParams.get('sort') || 'hotScore';
        const orderByParam = url.searchParams.get('orderBy') || sort;
        const orderBy = ORDER_BY_MAP[orderByParam] || 'hotScore';
        const limit = Math.min(24, Math.max(1, Number(url.searchParams.get('limit')) || 16));
        const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0);
        const hydrate = url.searchParams.get('hydrate') !== 'false';

        const sp = new URLSearchParams();
        if (q.trim()) sp.set('keyword', q.trim());
        if (/^\d+$/.test(category.trim())) sp.set('categories', category.trim());
        sp.set('orderBy', orderBy);
        sp.set('limit', String(limit));
        sp.set('offset', String(offset));

        const searchResp = await fetch(
          `${BAMBU_API_BASE}/search-service/select/design2?${sp.toString()}`,
          { headers: COMMON_HEADERS }
        );
        if (!searchResp.ok) {
          return jsonResponse({ error: `MakerWorld API HTTP ${searchResp.status}` }, 502);
        }
        const raw = await searchResp.json();
        const total = Number(raw.total ?? 0);
        const rawHits = Array.isArray(raw.hits)
          ? raw.hits.filter((h) => Boolean(h && typeof h === 'object'))
          : [];

        const hits = hydrate
          ? await mapWithConcurrency(rawHits, 6, async (hit) => {
              const id = Number(hit.id ?? 0);
              if (!id) return buildSkeletonModelFromHit(hit);
              try {
                return await fetchModelDetailWithEdgeCache(id, hit, ctx);
              } catch {
                return buildSkeletonModelFromHit(hit);
              }
            })
          : rawHits.map(buildSkeletonModelFromHit);

        return jsonResponse({
          total,
          returned: hits.length,
          offset,
          limit,
          source: 'live',
          hits,
        });
      } catch (err) {
        return jsonResponse(
          { error: err instanceof Error ? err.message : 'Arama sırasında hata oluştu.' },
          502
        );
      }
    }

    const modelMatch = pathname.match(/^\/api\/v1\/models\/(\d+)$/);
    if (modelMatch) {
      try {
        const modelId = Number(modelMatch[1]);
        const model = await fetchModelDetailWithEdgeCache(modelId, null, ctx);
        return jsonResponse(model);
      } catch (err) {
        return jsonResponse(
          { error: err instanceof Error ? err.message : 'Model bilgisi alınamadı.' },
          502
        );
      }
    }

    if (pathname === '/api/v1/image-proxy') {
      const rawUrl = url.searchParams.get('url') || '';
      const parsed = isAllowedExternalImageUrl(rawUrl);
      if (!parsed) {
        return jsonResponse({ error: 'İzin verilmeyen görsel adresi.' }, 400);
      }
      try {
        const upstream = await fetch(parsed.toString(), {
          headers: {
            'user-agent': 'Mozilla/5.0',
            referer: 'https://makerworld.com/',
          },
          cf: { cacheTtl: 86400, cacheEverything: true },
        });
        if (!upstream.ok) {
          return new Response(null, { status: 502, headers: corsHeaders() });
        }
        const rawCt = (upstream.headers.get('content-type') || '').toLowerCase();
        const bytes = new Uint8Array(await upstream.arrayBuffer());

        let resolvedType = '';
        if (bytes.length >= 4) {
          if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
            resolvedType = 'image/jpeg';
          } else if (
            bytes[0] === 0x89 &&
            bytes[1] === 0x50 &&
            bytes[2] === 0x4e &&
            bytes[3] === 0x47
          ) {
            resolvedType = 'image/png';
          } else if (
            bytes[0] === 0x47 &&
            bytes[1] === 0x49 &&
            bytes[2] === 0x46 &&
            bytes[3] === 0x38
          ) {
            resolvedType = 'image/gif';
          } else if (
            bytes.length >= 12 &&
            bytes[0] === 0x52 &&
            bytes[1] === 0x49 &&
            bytes[2] === 0x46 &&
            bytes[3] === 0x46 &&
            bytes[8] === 0x57 &&
            bytes[9] === 0x45 &&
            bytes[10] === 0x42 &&
            bytes[11] === 0x50
          ) {
            resolvedType = 'image/webp';
          }
        }
        if (!resolvedType) {
          if (rawCt.startsWith('image/') && !rawCt.includes('svg')) {
            resolvedType = rawCt.split(';')[0];
          } else {
            return new Response(null, { status: 400, headers: corsHeaders() });
          }
        }

        return new Response(bytes, {
          status: 200,
          headers: corsHeaders({
            'Content-Type': resolvedType,
            'X-Content-Type-Options': 'nosniff',
            'Cache-Control': 'public, max-age=86400',
          }),
        });
      } catch {
        return new Response(null, { status: 502, headers: corsHeaders() });
      }
    }

    return jsonResponse({ error: 'Uç nokta bulunamadı.' }, 404);
  },
};
