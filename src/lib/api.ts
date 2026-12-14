import { calculatePrintCost } from './costEngine.ts';
import {
  getSavedProxySecret,
  getSavedWorkerUrl,
  isUsingRemoteWorker,
  LOCAL_BACKEND_SENTINEL,
  localStore,
  normalizeWorkerUrl,
  type SettingsBackupPayload,
} from './localStore.ts';
import type {
  BasketItem,
  CostBreakdown,
  CostConfig,
  FavoriteItem,
  FilamentProfile,
  MakerModel,
  SearchQueryParams,
  SearchResponse,
} from './types.ts';

export function getApiBase(): string {
  const saved = getSavedWorkerUrl();
  if (!saved || saved === LOCAL_BACKEND_SENTINEL) return '';
  return saved;
}

export function getWorkerAuthHeaders(secretOverride?: string): Record<string, string> {
  const secret = (secretOverride !== undefined ? secretOverride : getSavedProxySecret()).trim();
  if (!secret) return {};
  return { 'X-Proxy-Secret': secret };
}

async function requestJson<T>(pathOrUrl: string, init?: RequestInit): Promise<T> {
  const isAbsolute = /^https?:\/\//i.test(pathOrUrl);
  const fullUrl = isAbsolute ? pathOrUrl : `${getApiBase()}${pathOrUrl}`;
  const isSimpleGet = !init?.method || init.method.toUpperCase() === 'GET';
  const authHeaders = isUsingRemoteWorker() ? getWorkerAuthHeaders() : {};

  const res = await fetch(fullUrl, {
    ...init,
    headers: {
      ...(isSimpleGet ? {} : { 'Content-Type': 'application/json' }),
      ...authHeaders,
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const errData = (await res.json()) as { error?: string };
      if (errData.error) message = errData.error;
    } catch {
      // ignore json parse error
    }
    if (res.status === 401) {
      throw new Error(message || 'X-Proxy-Secret şifresi yanlış veya eksik (HTTP 401).');
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export function getImageSrc(url: string): string {
  if (!url) return '';
  if (url.startsWith('/')) return url;
  const base = getApiBase();
  const sp = new URLSearchParams({ url });
  if (base) {
    const secret = getSavedProxySecret();
    if (secret) {
      sp.set('secret', secret);
    }
  }
  return `${base}/api/v1/image-proxy?${sp.toString()}`;
}

export interface CategoriesResponse {
  categories: Array<{ id: string; label: string }>;
  printers: string[];
  nozzles: number[];
  sorts: Array<{ id: string; label: string; remote: boolean }>;
}

export interface WorkerTestResult {
  ok: boolean;
  reachable: boolean;
  normalizedUrl: string;
  service: string;
  authProtected: boolean;
  authValid: boolean;
  status: number;
  latencyMs: number;
  message: string;
}

export async function testWorkerHealth(
  rawUrl: string,
  secretInput?: string
): Promise<WorkerTestResult> {
  const normalized = normalizeWorkerUrl(rawUrl);
  const isLocal = normalized === LOCAL_BACKEND_SENTINEL;
  const target = isLocal ? '/api/v1/health' : `${normalized}/api/v1/health`;
  const secret = (secretInput ?? '').trim();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  const start = performance.now();
  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (!isLocal && secret) {
      headers['X-Proxy-Secret'] = secret;
    }
    const res = await fetch(target, {
      headers,
      signal: controller.signal,
    });
    const latencyMs = Math.round(performance.now() - start);
    let data: {
      ok?: boolean;
      service?: string;
      authProtected?: boolean;
      authValid?: boolean;
      error?: string;
    } = {};
    try {
      data = (await res.json()) as typeof data;
    } catch {
      // non-json
    }

    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        reachable: true,
        normalizedUrl: normalized,
        service: data.service || 'Cloudflare Worker',
        authProtected: true,
        authValid: false,
        status: res.status,
        latencyMs,
        message:
          data.error ||
          'Worker çalışıyor ancak X-Proxy-Secret şifresi yanlış veya eksik (HTTP 401).',
      };
    }

    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        reachable: true,
        normalizedUrl: normalized,
        service: data.service || 'Sunucu',
        authProtected: Boolean(data.authProtected),
        authValid: false,
        status: res.status,
        latencyMs,
        message: data.error || `Sunucu beklenmeyen yanıt döndürdü (HTTP ${res.status}).`,
      };
    }

    const authProtected = Boolean(data.authProtected);
    const message = authProtected
      ? `Worker çalışıyor · X-Proxy-Secret doğrulandı (${latencyMs} ms)`
      : secret
        ? `Worker çalışıyor · Sunucuda PROXY_SECRET tanımlı değil, şifresiz açık (${latencyMs} ms)`
        : `Worker çalışıyor · Bağlantı başarılı (${latencyMs} ms)`;

    return {
      ok: true,
      reachable: true,
      normalizedUrl: normalized,
      service: data.service || 'MakerMetre Worker',
      authProtected,
      authValid: true,
      status: res.status,
      latencyMs,
      message,
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - start);
    const msg =
      err instanceof DOMException && err.name === 'AbortError'
        ? 'Bağlantı zaman aşımına uğradı (8 sn). Worker adresini kontrol edin.'
        : 'Worker adresine ulaşılamadı. URL, internet veya CORS ayarlarını kontrol edin.';
    return {
      ok: false,
      reachable: false,
      normalizedUrl: normalized,
      service: '',
      authProtected: false,
      authValid: false,
      status: 0,
      latencyMs,
      message: msg,
    };
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  getCategories(): Promise<CategoriesResponse> {
    return requestJson('/api/v1/categories');
  },

  async searchModels(params: Partial<SearchQueryParams>): Promise<SearchResponse> {
    const sp = new URLSearchParams();
    if (params.q) sp.set('q', params.q);
    if (params.category) sp.set('category', params.category);
    if (params.sort) sp.set('sort', params.sort);
    if (params.orderBy) sp.set('orderBy', params.orderBy);
    if (params.limit) sp.set('limit', String(params.limit));
    if (params.offset !== undefined) sp.set('offset', String(params.offset));
    if (params.printer) sp.set('printer', params.printer);
    if (params.nozzle) sp.set('nozzle', params.nozzle);
    if (params.multicolor && params.multicolor !== 'all') sp.set('multicolor', params.multicolor);
    if (params.maxGrams) sp.set('maxGrams', String(params.maxGrams));
    if (params.maxMinutes) sp.set('maxMinutes', String(params.maxMinutes));
    if (params.maxCost) sp.set('maxCost', String(params.maxCost));
    if (params.printableOnly) sp.set('printableOnly', 'true');

    const raw = await requestJson<
      Omit<SearchResponse, 'hits'> & { hits: Array<MakerModel & { cost?: CostBreakdown }> }
    >(`/api/v1/search?${sp.toString()}`);

    const cfg = isUsingRemoteWorker() ? localStore.getConfig() : null;
    const profs = isUsingRemoteWorker() ? localStore.getProfiles() : null;

    const hits = raw.hits.map((model) => {
      if (model.cost) return model as MakerModel & { cost: CostBreakdown };
      const cost = calculatePrintCost({
        weightG: model.weightG,
        printSeconds: model.printSeconds,
        filaments: model.filaments,
        config: cfg ?? localStore.getConfig(),
        profiles: profs ?? localStore.getProfiles(),
      });
      return { ...model, cost };
    });

    return { ...raw, hits };
  },

  async getModelDetail(
    modelId: number,
    profileId?: number
  ): Promise<MakerModel & { cost: CostBreakdown }> {
    const qs = profileId ? `?profileId=${encodeURIComponent(String(profileId))}` : '';
    const model = await requestJson<MakerModel & { cost?: CostBreakdown }>(
      `/api/v1/models/${encodeURIComponent(String(modelId))}${qs}`
    );
    if (model.cost) return model as MakerModel & { cost: CostBreakdown };
    const cost = calculatePrintCost({
      weightG: model.weightG,
      printSeconds: model.printSeconds,
      filaments: model.filaments,
      config: localStore.getConfig(),
      profiles: localStore.getProfiles(),
    });
    return { ...model, cost };
  },

  async getConfig(): Promise<CostConfig> {
    if (isUsingRemoteWorker()) return localStore.getConfig();
    return requestJson('/api/v1/config');
  },

  async updateConfig(patch: Partial<CostConfig>): Promise<CostConfig> {
    if (isUsingRemoteWorker()) return localStore.updateConfig(patch);
    return requestJson('/api/v1/config', {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
  },

  async getProfiles(): Promise<{ profiles: FilamentProfile[] }> {
    if (isUsingRemoteWorker()) return { profiles: localStore.getProfiles() };
    return requestJson('/api/v1/profiles');
  },

  async createProfile(input: {
    name: string;
    material: string;
    brand?: string;
    colorHex?: string;
    pricePerKgTry: number;
    spoolWeightG?: number;
    isDefault?: boolean;
  }): Promise<FilamentProfile> {
    if (isUsingRemoteWorker()) return localStore.createProfile(input);
    return requestJson('/api/v1/profiles', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async updateProfile(
    id: number,
    input: Partial<Omit<FilamentProfile, 'id' | 'createdAt'>>
  ): Promise<FilamentProfile> {
    if (isUsingRemoteWorker()) return localStore.updateProfile(id, input);
    return requestJson(`/api/v1/profiles/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  async deleteProfile(id: number): Promise<{ deleted: boolean; id: number }> {
    if (isUsingRemoteWorker()) return localStore.deleteProfile(id);
    return requestJson(`/api/v1/profiles/${id}`, { method: 'DELETE' });
  },

  async getFavorites(): Promise<{ favorites: FavoriteItem[] }> {
    if (isUsingRemoteWorker()) return { favorites: localStore.getFavorites() };
    return requestJson('/api/v1/favorites');
  },

  async addFavorite(input: {
    modelId: number;
    profileId?: number | null;
    title: string;
    slug?: string;
    cover?: string;
    creatorName?: string;
    weightG?: number;
    printSeconds?: number;
    filamentsJson?: string;
    notes?: string;
  }): Promise<FavoriteItem> {
    if (isUsingRemoteWorker()) return localStore.addFavorite(input);
    return requestJson('/api/v1/favorites', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async removeFavorite(modelId: number): Promise<{ deleted: boolean }> {
    if (isUsingRemoteWorker()) return localStore.removeFavorite(modelId);
    return requestJson(`/api/v1/favorites/${modelId}`, { method: 'DELETE' });
  },

  async getBasket(): Promise<{ items: BasketItem[] }> {
    if (isUsingRemoteWorker()) return { items: localStore.getBasket() };
    return requestJson('/api/v1/basket');
  },

  async addToBasket(input: {
    modelId: number;
    profileId?: number | null;
    profileTitle?: string;
    title: string;
    slug?: string;
    cover?: string;
    weightG?: number;
    printSeconds?: number;
    filamentsJson?: string;
    quantity?: number;
  }): Promise<BasketItem> {
    if (isUsingRemoteWorker()) return localStore.addToBasket(input);
    return requestJson('/api/v1/basket', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async updateBasketItem(id: number, quantity: number): Promise<BasketItem> {
    if (isUsingRemoteWorker()) return localStore.updateBasketItem(id, quantity);
    return requestJson(`/api/v1/basket/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ quantity }),
    });
  },

  async removeBasketItem(id: number): Promise<{ deleted: boolean }> {
    if (isUsingRemoteWorker()) return localStore.removeBasketItem(id);
    return requestJson(`/api/v1/basket/${id}`, { method: 'DELETE' });
  },

  async clearBasket(): Promise<{ cleared: boolean }> {
    if (isUsingRemoteWorker()) return localStore.clearBasket();
    return requestJson('/api/v1/basket', { method: 'DELETE' });
  },

  async importSettingsBackup(payload: SettingsBackupPayload): Promise<{
    config: CostConfig;
    profiles: FilamentProfile[];
    favorites: FavoriteItem[];
    basket: BasketItem[];
  }> {
    if (isUsingRemoteWorker()) {
      return localStore.replaceAll(payload);
    }

    // Mirror into browser localStorage too so switching to Cloudflare Worker later preserves settings
    localStore.replaceAll(payload);

    // Sync profiles into local SQLite
    const existingProfilesRes = await this.getProfiles();
    const existingIds = existingProfilesRes.profiles.map((p) => p.id);
    const idMap = new Map<number, number>();

    for (const prof of payload.profiles) {
      const created = await this.createProfile({
        name: prof.name,
        material: prof.material,
        brand: prof.brand,
        colorHex: prof.colorHex,
        pricePerKgTry: prof.pricePerKgTry,
        spoolWeightG: prof.spoolWeightG,
        isDefault: prof.isDefault,
      });
      idMap.set(prof.id, created.id);
    }

    for (const oldId of existingIds) {
      await this.deleteProfile(oldId).catch(() => {});
    }

    const mappedActiveId =
      idMap.get(payload.config.activeProfileId) ??
      Array.from(idMap.values())[0] ??
      payload.config.activeProfileId;

    await this.updateConfig({
      ...payload.config,
      activeProfileId: mappedActiveId,
    });

    // Sync favorites
    const existingFavs = await this.getFavorites();
    for (const fav of existingFavs.favorites) {
      await this.removeFavorite(fav.modelId).catch(() => {});
    }
    for (const fav of payload.favorites) {
      await this.addFavorite({
        modelId: fav.modelId,
        profileId: fav.profileId,
        title: fav.title,
        slug: fav.slug,
        cover: fav.cover,
        creatorName: fav.creatorName,
        weightG: fav.weightG,
        printSeconds: fav.printSeconds,
        filamentsJson: fav.filamentsJson,
        notes: fav.notes,
      }).catch(() => {});
    }

    // Sync basket
    await this.clearBasket().catch(() => {});
    for (const item of payload.basket) {
      await this.addToBasket({
        modelId: item.modelId,
        profileId: item.profileId,
        profileTitle: item.profileTitle,
        title: item.title,
        slug: item.slug,
        cover: item.cover,
        weightG: item.weightG,
        printSeconds: item.printSeconds,
        filamentsJson: item.filamentsJson,
        quantity: item.quantity,
      }).catch(() => {});
    }

    const [cfgRes, profRes, favRes, bskRes] = await Promise.all([
      this.getConfig(),
      this.getProfiles(),
      this.getFavorites(),
      this.getBasket(),
    ]);
    return {
      config: cfgRes,
      profiles: profRes.profiles,
      favorites: favRes.favorites,
      basket: bskRes.items,
    };
  },

  async resetCostSettings(): Promise<{ config: CostConfig; profiles: FilamentProfile[] }> {
    const defaults = localStore.resetDefaults();
    if (isUsingRemoteWorker()) {
      return defaults;
    }

    const existingProfilesRes = await this.getProfiles();
    const existingIds = existingProfilesRes.profiles.map((p) => p.id);
    let defaultCreatedId = 1;
    for (const prof of defaults.profiles) {
      const created = await this.createProfile({
        name: prof.name,
        material: prof.material,
        brand: prof.brand,
        colorHex: prof.colorHex,
        pricePerKgTry: prof.pricePerKgTry,
        spoolWeightG: prof.spoolWeightG,
        isDefault: prof.isDefault,
      });
      if (prof.isDefault) defaultCreatedId = created.id;
    }
    for (const oldId of existingIds) {
      await this.deleteProfile(oldId).catch(() => {});
    }

    const updatedCfg = await this.updateConfig({
      ...defaults.config,
      activeProfileId: defaultCreatedId,
    });
    const profRes = await this.getProfiles();
    return { config: updatedCfg, profiles: profRes.profiles };
  },
};
