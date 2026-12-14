import type {
  BasketItem,
  CostConfig,
  FavoriteItem,
  FilamentProfile,
} from './types.ts';

const KEYS = {
  workerUrl: 'makermetre_worker_url',
  proxySecret: 'makermetre_proxy_secret',
  config: 'makermetre_config_v1',
  profiles: 'makermetre_profiles_v1',
  favorites: 'makermetre_favorites_v1',
  basket: 'makermetre_basket_v1',
} as const;

export const LOCAL_BACKEND_SENTINEL = 'local';

const DEFAULT_PROFILES: FilamentProfile[] = [
  { id: 1, name: 'Standart PLA', material: 'PLA', brand: 'Bambu / Porima', colorHex: '#00AE42', pricePerKgTry: 650, spoolWeightG: 1000, isDefault: true },
  { id: 2, name: 'PLA+ Yüksek Mukavemet', material: 'PLA+', brand: 'eSUN / Sunlu', colorHex: '#3B82F6', pricePerKgTry: 720, spoolWeightG: 1000, isDefault: false },
  { id: 3, name: 'Matte PLA', material: 'MATTE PLA', brand: 'Bambu Lab', colorHex: '#94A3B8', pricePerKgTry: 780, spoolWeightG: 1000, isDefault: false },
  { id: 4, name: 'Silk PLA Parlak', material: 'SILK PLA', brand: 'eSUN', colorHex: '#EAB308', pricePerKgTry: 890, spoolWeightG: 1000, isDefault: false },
  { id: 5, name: 'PETG Dayanıklı', material: 'PETG', brand: 'Porima / Bambu', colorHex: '#F97316', pricePerKgTry: 740, spoolWeightG: 1000, isDefault: false },
  { id: 6, name: 'ABS / ASA Teknik', material: 'ABS', brand: 'Bambu / eSUN', colorHex: '#EF4444', pricePerKgTry: 850, spoolWeightG: 1000, isDefault: false },
  { id: 7, name: 'TPU 95A Esnek', material: 'TPU', brand: 'eSUN', colorHex: '#A855F7', pricePerKgTry: 1050, spoolWeightG: 1000, isDefault: false },
  { id: 8, name: 'PLA-CF Karbon Fiber', material: 'PLA-CF', brand: 'Bambu Lab', colorHex: '#52525B', pricePerKgTry: 1350, spoolWeightG: 1000, isDefault: false },
];

const DEFAULT_CONFIG: CostConfig = {
  id: 1,
  electricityPriceKwh: 3.6,
  printerPowerWatts: 120,
  wastePercent: 10,
  hourlyWearTry: 5,
  profitMarginPercent: 35,
  currency: 'TRY',
  usdRate: 38.5,
  eurRate: 41.8,
  activeProfileId: 1,
  autoMatchMaterial: true,
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

export function normalizeWorkerUrl(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed === LOCAL_BACKEND_SENTINEL) return LOCAL_BACKEND_SENTINEL;
  if (!trimmed) return '';
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  const parsed = new URL(withScheme);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Yalnızca https:// veya http:// adresleri desteklenir.');
  }
  // Allow http only for localhost / 127.0.0.1 wrangler dev testing
  if (
    parsed.protocol === 'http:' &&
    parsed.hostname !== 'localhost' &&
    parsed.hostname !== '127.0.0.1'
  ) {
    throw new Error('Uzak Cloudflare Worker adresi https:// ile başlamalıdır.');
  }
  return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
}

export function getSavedWorkerUrl(): string {
  try {
    return localStorage.getItem(KEYS.workerUrl) || '';
  } catch {
    return '';
  }
}

export function saveWorkerUrl(rawUrl: string): string {
  const normalized = normalizeWorkerUrl(rawUrl);
  localStorage.setItem(KEYS.workerUrl, normalized);
  return normalized;
}

export function clearSavedWorkerUrl(): void {
  try {
    localStorage.removeItem(KEYS.workerUrl);
  } catch {
    // ignore
  }
}

export function getSavedProxySecret(): string {
  try {
    return localStorage.getItem(KEYS.proxySecret) || '';
  } catch {
    return '';
  }
}

export function saveProxySecret(rawSecret: string): string {
  const trimmed = rawSecret.trim();
  try {
    if (trimmed) {
      localStorage.setItem(KEYS.proxySecret, trimmed);
    } else {
      localStorage.removeItem(KEYS.proxySecret);
    }
  } catch {
    // ignore
  }
  return trimmed;
}

export function clearSavedProxySecret(): void {
  try {
    localStorage.removeItem(KEYS.proxySecret);
  } catch {
    // ignore
  }
}

export function isUsingRemoteWorker(): boolean {
  const saved = getSavedWorkerUrl();
  return Boolean(saved && saved !== LOCAL_BACKEND_SENTINEL);
}

export const localStore = {
  getConfig(): CostConfig {
    return { ...DEFAULT_CONFIG, ...readJson<Partial<CostConfig>>(KEYS.config, {}) };
  },

  updateConfig(patch: Partial<CostConfig>): CostConfig {
    const next: CostConfig = {
      ...this.getConfig(),
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    writeJson(KEYS.config, next);
    return next;
  },

  getProfiles(): FilamentProfile[] {
    const list = readJson<FilamentProfile[]>(KEYS.profiles, []);
    if (!Array.isArray(list) || list.length === 0) {
      writeJson(KEYS.profiles, DEFAULT_PROFILES);
      return [...DEFAULT_PROFILES];
    }
    return list;
  },

  createProfile(input: {
    name: string;
    material: string;
    brand?: string;
    colorHex?: string;
    pricePerKgTry: number;
    spoolWeightG?: number;
    isDefault?: boolean;
  }): FilamentProfile {
    const list = this.getProfiles();
    const nextId = list.reduce((max, p) => Math.max(max, p.id), 0) + 1;
    const created: FilamentProfile = {
      id: nextId,
      name: input.name.trim().slice(0, 80),
      material: (input.material || 'PLA').trim().toUpperCase().slice(0, 32),
      brand: (input.brand || '').trim().slice(0, 60),
      colorHex: /^#[0-9a-fA-F]{6}$/.test(input.colorHex || '') ? String(input.colorHex) : '#00AE42',
      pricePerKgTry: Math.max(0, Number(input.pricePerKgTry) || 0),
      spoolWeightG: Math.max(50, Number(input.spoolWeightG) || 1000),
      isDefault: Boolean(input.isDefault),
      createdAt: new Date().toISOString(),
    };
    const updated = created.isDefault
      ? [...list.map((p) => ({ ...p, isDefault: false })), created]
      : [...list, created];
    writeJson(KEYS.profiles, updated);
    if (created.isDefault) {
      this.updateConfig({ activeProfileId: created.id });
    }
    return created;
  },

  updateProfile(
    id: number,
    patch: Partial<Omit<FilamentProfile, 'id' | 'createdAt'>>
  ): FilamentProfile {
    const list = this.getProfiles();
    let target: FilamentProfile | null = null;
    const next = list.map((p) => {
      if (p.id === id) {
        target = { ...p, ...patch };
        return target;
      }
      return patch.isDefault ? { ...p, isDefault: false } : p;
    });
    if (!target) throw new Error('Profil bulunamadı.');
    writeJson(KEYS.profiles, next);
    if (patch.isDefault) {
      this.updateConfig({ activeProfileId: id });
    }
    return target;
  },

  deleteProfile(id: number): { deleted: boolean; id: number } {
    const list = this.getProfiles();
    if (list.length <= 1) throw new Error('En az bir filament profili kalmalıdır.');
    const next = list.filter((p) => p.id !== id);
    writeJson(KEYS.profiles, next);
    const cfg = this.getConfig();
    if (cfg.activeProfileId === id && next[0]) {
      this.updateConfig({ activeProfileId: next[0].id });
    }
    return { deleted: true, id };
  },

  getFavorites(): FavoriteItem[] {
    return readJson<FavoriteItem[]>(KEYS.favorites, []);
  },

  addFavorite(input: {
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
  }): FavoriteItem {
    const list = this.getFavorites();
    const item: FavoriteItem = {
      id: Date.now(),
      modelId: input.modelId,
      profileId: input.profileId ?? null,
      title: input.title,
      slug: input.slug ?? '',
      cover: input.cover ?? '',
      creatorName: input.creatorName ?? '',
      weightG: input.weightG ?? 0,
      printSeconds: input.printSeconds ?? 0,
      filamentsJson: input.filamentsJson ?? '[]',
      notes: input.notes ?? '',
      createdAt: new Date().toISOString(),
    };
    const next = [item, ...list.filter((f) => f.modelId !== input.modelId)];
    writeJson(KEYS.favorites, next);
    return item;
  },

  removeFavorite(modelId: number): { deleted: boolean } {
    const next = this.getFavorites().filter((f) => f.modelId !== modelId);
    writeJson(KEYS.favorites, next);
    return { deleted: true };
  },

  getBasket(): BasketItem[] {
    return readJson<BasketItem[]>(KEYS.basket, []);
  },

  addToBasket(input: {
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
  }): BasketItem {
    const list = this.getBasket();
    const qty = Math.max(1, Math.min(999, Math.floor(Number(input.quantity) || 1)));
    const existing = list.find(
      (b) => b.modelId === input.modelId && (b.profileId ?? null) === (input.profileId ?? null)
    );
    if (existing) {
      const updated: BasketItem = { ...existing, quantity: Math.min(999, existing.quantity + qty) };
      writeJson(
        KEYS.basket,
        list.map((b) => (b.id === existing.id ? updated : b))
      );
      return updated;
    }
    const created: BasketItem = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      modelId: input.modelId,
      profileId: input.profileId ?? null,
      profileTitle: input.profileTitle ?? '',
      title: input.title,
      slug: input.slug ?? '',
      cover: input.cover ?? '',
      weightG: input.weightG ?? 0,
      printSeconds: input.printSeconds ?? 0,
      filamentsJson: input.filamentsJson ?? '[]',
      quantity: qty,
      createdAt: new Date().toISOString(),
    };
    writeJson(KEYS.basket, [created, ...list]);
    return created;
  },

  updateBasketItem(id: number, quantity: number): BasketItem {
    const safeQty = Math.max(1, Math.min(999, Math.floor(Number(quantity) || 1)));
    const list = this.getBasket();
    let updated: BasketItem | null = null;
    const next = list.map((b) => {
      if (b.id === id) {
        updated = { ...b, quantity: safeQty };
        return updated;
      }
      return b;
    });
    if (!updated) throw new Error('Sepet öğesi bulunamadı.');
    writeJson(KEYS.basket, next);
    return updated;
  },

  removeBasketItem(id: number): { deleted: boolean } {
    writeJson(
      KEYS.basket,
      this.getBasket().filter((b) => b.id !== id)
    );
    return { deleted: true };
  },

  clearBasket(): { cleared: boolean } {
    writeJson(KEYS.basket, []);
    return { cleared: true };
  },
};
