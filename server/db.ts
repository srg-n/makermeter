import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  BasketItem,
  CostConfig,
  CurrencyCode,
  FavoriteItem,
  FilamentProfile,
  MakerModel,
} from '../src/lib/types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'makermetre.db');
const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS filament_profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    material TEXT NOT NULL,
    brand TEXT NOT NULL DEFAULT '',
    color_hex TEXT NOT NULL DEFAULT '#00AE42',
    price_per_kg_try REAL NOT NULL,
    spool_weight_g REAL NOT NULL DEFAULT 1000,
    is_default INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS cost_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    electricity_price_kwh REAL NOT NULL DEFAULT 3.6,
    printer_power_watts REAL NOT NULL DEFAULT 120,
    waste_percent REAL NOT NULL DEFAULT 10,
    hourly_wear_try REAL NOT NULL DEFAULT 5,
    profit_margin_percent REAL NOT NULL DEFAULT 35,
    currency TEXT NOT NULL DEFAULT 'TRY',
    usd_rate REAL NOT NULL DEFAULT 38.5,
    eur_rate REAL NOT NULL DEFAULT 41.8,
    active_profile_id INTEGER NOT NULL DEFAULT 1,
    auto_match_material INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS favorites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    model_id INTEGER NOT NULL UNIQUE,
    profile_id INTEGER,
    title TEXT NOT NULL,
    slug TEXT NOT NULL DEFAULT '',
    cover TEXT NOT NULL DEFAULT '',
    creator_name TEXT NOT NULL DEFAULT '',
    weight_g REAL NOT NULL DEFAULT 0,
    print_seconds INTEGER NOT NULL DEFAULT 0,
    filaments_json TEXT NOT NULL DEFAULT '[]',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS print_basket (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    model_id INTEGER NOT NULL,
    profile_id INTEGER,
    profile_title TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL,
    slug TEXT NOT NULL DEFAULT '',
    cover TEXT NOT NULL DEFAULT '',
    weight_g REAL NOT NULL DEFAULT 0,
    print_seconds INTEGER NOT NULL DEFAULT 0,
    filaments_json TEXT NOT NULL DEFAULT '[]',
    quantity INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS model_cache (
    model_id INTEGER PRIMARY KEY,
    payload_json TEXT NOT NULL,
    cached_at INTEGER NOT NULL
  );
`);

// Seed realistic Turkish 3D printing filament profiles on first boot
const profileCountRow = db.prepare('SELECT COUNT(*) as cnt FROM filament_profiles').get() as { cnt: number };
if (profileCountRow.cnt === 0) {
  const insertProfile = db.prepare(`
    INSERT INTO filament_profiles (name, material, brand, color_hex, price_per_kg_try, spool_weight_g, is_default)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const defaults: Array<[string, string, string, string, number, number, number]> = [
    ['Standart PLA', 'PLA', 'Bambu / Porima', '#00AE42', 650, 1000, 1],
    ['PLA+ Yüksek Mukavemet', 'PLA+', 'eSUN / Sunlu', '#3B82F6', 720, 1000, 0],
    ['Matte PLA', 'MATTE PLA', 'Bambu Lab', '#94A3B8', 780, 1000, 0],
    ['Silk PLA Parlak', 'SILK PLA', 'eSUN', '#EAB308', 890, 1000, 0],
    ['PETG Dayanıklı', 'PETG', 'Porima / Bambu', '#F97316', 740, 1000, 0],
    ['ABS / ASA Teknik', 'ABS', 'Bambu / eSUN', '#EF4444', 850, 1000, 0],
    ['TPU 95A Esnek', 'TPU', 'eSUN', '#A855F7', 1050, 1000, 0],
    ['PLA-CF Karbon Fiber', 'PLA-CF', 'Bambu Lab', '#52525B', 1350, 1000, 0],
  ];
  for (const row of defaults) {
    insertProfile.run(...row);
  }
}

const configRow = db.prepare('SELECT id FROM cost_config WHERE id = 1').get();
if (!configRow) {
  const firstProfile = db.prepare('SELECT id FROM filament_profiles ORDER BY is_default DESC, id ASC LIMIT 1').get() as { id: number } | undefined;
  db.prepare(`
    INSERT INTO cost_config (
      id, electricity_price_kwh, printer_power_watts, waste_percent,
      hourly_wear_try, profit_margin_percent, currency, usd_rate, eur_rate,
      active_profile_id, auto_match_material
    ) VALUES (1, 3.6, 120, 10, 5, 35, 'TRY', 38.5, 41.8, ?, 1)
  `).run(firstProfile?.id ?? 1);
}

function mapProfileRow(row: Record<string, unknown>): FilamentProfile {
  return {
    id: Number(row.id),
    name: String(row.name),
    material: String(row.material),
    brand: String(row.brand ?? ''),
    colorHex: String(row.color_hex ?? '#00AE42'),
    pricePerKgTry: Number(row.price_per_kg_try),
    spoolWeightG: Number(row.spool_weight_g),
    isDefault: Boolean(row.is_default),
    createdAt: row.created_at ? String(row.created_at) : undefined,
  };
}

function mapConfigRow(row: Record<string, unknown>): CostConfig {
  const rawCurr = String(row.currency ?? 'TRY');
  const currency: CurrencyCode =
    rawCurr === 'USD' || rawCurr === 'EUR' ? rawCurr : 'TRY';
  return {
    id: Number(row.id),
    electricityPriceKwh: Number(row.electricity_price_kwh),
    printerPowerWatts: Number(row.printer_power_watts),
    wastePercent: Number(row.waste_percent),
    hourlyWearTry: Number(row.hourly_wear_try),
    profitMarginPercent: Number(row.profit_margin_percent),
    currency,
    usdRate: Number(row.usd_rate),
    eurRate: Number(row.eur_rate),
    activeProfileId: Number(row.active_profile_id),
    autoMatchMaterial: Boolean(row.auto_match_material),
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

export function getCostConfig(): CostConfig {
  const row = db.prepare('SELECT * FROM cost_config WHERE id = 1').get() as Record<string, unknown>;
  return mapConfigRow(row);
}

export function updateCostConfig(patch: Partial<CostConfig>): CostConfig {
  const current = getCostConfig();
  const safeNum = (val: unknown, fallback: number, min = 0, max = 1_000_000): number => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };
  const nextCurrency: CurrencyCode =
    patch.currency === 'USD' || patch.currency === 'EUR' || patch.currency === 'TRY'
      ? patch.currency
      : current.currency;

  const next = {
    electricityPriceKwh: safeNum(patch.electricityPriceKwh, current.electricityPriceKwh, 0, 1000),
    printerPowerWatts: safeNum(patch.printerPowerWatts, current.printerPowerWatts, 0, 10000),
    wastePercent: safeNum(patch.wastePercent, current.wastePercent, 0, 500),
    hourlyWearTry: safeNum(patch.hourlyWearTry, current.hourlyWearTry, 0, 10000),
    profitMarginPercent: safeNum(patch.profitMarginPercent, current.profitMarginPercent, 0, 2000),
    currency: nextCurrency,
    usdRate: safeNum(patch.usdRate, current.usdRate, 0.01, 10000),
    eurRate: safeNum(patch.eurRate, current.eurRate, 0.01, 10000),
    activeProfileId: Math.max(1, Math.floor(safeNum(patch.activeProfileId, current.activeProfileId, 1, 1_000_000))),
    autoMatchMaterial:
      typeof patch.autoMatchMaterial === 'boolean'
        ? patch.autoMatchMaterial
        : current.autoMatchMaterial,
  };

  db.prepare(`
    UPDATE cost_config SET
      electricity_price_kwh = ?,
      printer_power_watts = ?,
      waste_percent = ?,
      hourly_wear_try = ?,
      profit_margin_percent = ?,
      currency = ?,
      usd_rate = ?,
      eur_rate = ?,
      active_profile_id = ?,
      auto_match_material = ?,
      updated_at = datetime('now')
    WHERE id = 1
  `).run(
    next.electricityPriceKwh,
    next.printerPowerWatts,
    next.wastePercent,
    next.hourlyWearTry,
    next.profitMarginPercent,
    next.currency,
    next.usdRate,
    next.eurRate,
    next.activeProfileId,
    next.autoMatchMaterial ? 1 : 0
  );

  return getCostConfig();
}

export function listFilamentProfiles(): FilamentProfile[] {
  const rows = db
    .prepare('SELECT * FROM filament_profiles ORDER BY is_default DESC, id ASC')
    .all() as Array<Record<string, unknown>>;
  return rows.map(mapProfileRow);
}

export function createFilamentProfile(input: {
  name: string;
  material: string;
  brand?: string;
  colorHex?: string;
  pricePerKgTry: number;
  spoolWeightG?: number;
  isDefault?: boolean;
}): FilamentProfile {
  const name = String(input.name || '').trim().slice(0, 80);
  const material = String(input.material || 'PLA').trim().toUpperCase().slice(0, 32);
  const brand = String(input.brand || '').trim().slice(0, 60);
  const colorHex = /^#[0-9a-fA-F]{6}$/.test(String(input.colorHex || ''))
    ? String(input.colorHex)
    : '#00AE42';
  const pricePerKgTry = Math.max(0, Number(input.pricePerKgTry) || 0);
  const spoolWeightG = Math.max(50, Number(input.spoolWeightG) || 1000);
  const isDefault = Boolean(input.isDefault);

  if (!name) {
    throw new Error('Profil adı boş olamaz.');
  }

  if (isDefault) {
    db.prepare('UPDATE filament_profiles SET is_default = 0').run();
  }

  const res = db
    .prepare(`
      INSERT INTO filament_profiles (name, material, brand, color_hex, price_per_kg_try, spool_weight_g, is_default)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(name, material, brand, colorHex, pricePerKgTry, spoolWeightG, isDefault ? 1 : 0);

  const inserted = db
    .prepare('SELECT * FROM filament_profiles WHERE id = ?')
    .get(Number(res.lastInsertRowid)) as Record<string, unknown>;

  if (isDefault) {
    updateCostConfig({ activeProfileId: Number(res.lastInsertRowid) });
  }

  return mapProfileRow(inserted);
}

export function updateFilamentProfile(
  id: number,
  input: Partial<{
    name: string;
    material: string;
    brand: string;
    colorHex: string;
    pricePerKgTry: number;
    spoolWeightG: number;
    isDefault: boolean;
  }>
): FilamentProfile | null {
  const existing = db
    .prepare('SELECT * FROM filament_profiles WHERE id = ?')
    .get(id) as Record<string, unknown> | undefined;
  if (!existing) return null;

  const cur = mapProfileRow(existing);
  const name = input.name !== undefined ? String(input.name).trim().slice(0, 80) : cur.name;
  const material =
    input.material !== undefined
      ? String(input.material).trim().toUpperCase().slice(0, 32)
      : cur.material;
  const brand = input.brand !== undefined ? String(input.brand).trim().slice(0, 60) : cur.brand;
  const colorHex =
    input.colorHex !== undefined && /^#[0-9a-fA-F]{6}$/.test(input.colorHex)
      ? input.colorHex
      : cur.colorHex;
  const pricePerKgTry =
    input.pricePerKgTry !== undefined
      ? Math.max(0, Number(input.pricePerKgTry) || 0)
      : cur.pricePerKgTry;
  const spoolWeightG =
    input.spoolWeightG !== undefined
      ? Math.max(50, Number(input.spoolWeightG) || 1000)
      : cur.spoolWeightG;
  const isDefault = input.isDefault !== undefined ? Boolean(input.isDefault) : cur.isDefault;

  if (isDefault) {
    db.prepare('UPDATE filament_profiles SET is_default = 0').run();
  }

  db.prepare(`
    UPDATE filament_profiles SET
      name = ?,
      material = ?,
      brand = ?,
      color_hex = ?,
      price_per_kg_try = ?,
      spool_weight_g = ?,
      is_default = ?
    WHERE id = ?
  `).run(name || cur.name, material || cur.material, brand, colorHex, pricePerKgTry, spoolWeightG, isDefault ? 1 : 0, id);

  if (isDefault) {
    updateCostConfig({ activeProfileId: id });
  }

  const updated = db
    .prepare('SELECT * FROM filament_profiles WHERE id = ?')
    .get(id) as Record<string, unknown>;
  return mapProfileRow(updated);
}

export function deleteFilamentProfile(id: number): boolean {
  const count = (db.prepare('SELECT COUNT(*) as cnt FROM filament_profiles').get() as { cnt: number }).cnt;
  if (count <= 1) {
    throw new Error('En az bir filament profili kalmalıdır.');
  }
  const info = db.prepare('DELETE FROM filament_profiles WHERE id = ?').run(id);
  const cfg = getCostConfig();
  if (cfg.activeProfileId === id) {
    const first = db.prepare('SELECT id FROM filament_profiles ORDER BY is_default DESC, id ASC LIMIT 1').get() as { id: number };
    updateCostConfig({ activeProfileId: first.id });
  }
  return info.changes > 0;
}

export function listFavorites(): FavoriteItem[] {
  const rows = db
    .prepare('SELECT * FROM favorites ORDER BY created_at DESC, id DESC')
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: Number(r.id),
    modelId: Number(r.model_id),
    profileId: r.profile_id !== null ? Number(r.profile_id) : null,
    title: String(r.title),
    slug: String(r.slug ?? ''),
    cover: String(r.cover ?? ''),
    creatorName: String(r.creator_name ?? ''),
    weightG: Number(r.weight_g ?? 0),
    printSeconds: Number(r.print_seconds ?? 0),
    filamentsJson: String(r.filaments_json ?? '[]'),
    notes: String(r.notes ?? ''),
    createdAt: String(r.created_at ?? ''),
  }));
}

export function upsertFavorite(input: {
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
  const modelId = Math.floor(Number(input.modelId));
  if (!Number.isFinite(modelId) || modelId <= 0) {
    throw new Error('Geçersiz model ID.');
  }

  db.prepare(`
    INSERT INTO favorites (model_id, profile_id, title, slug, cover, creator_name, weight_g, print_seconds, filaments_json, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(model_id) DO UPDATE SET
      profile_id = excluded.profile_id,
      title = excluded.title,
      slug = excluded.slug,
      cover = excluded.cover,
      creator_name = excluded.creator_name,
      weight_g = excluded.weight_g,
      print_seconds = excluded.print_seconds,
      filaments_json = excluded.filaments_json,
      notes = excluded.notes
  `).run(
    modelId,
    input.profileId ?? null,
    String(input.title || '').slice(0, 200),
    String(input.slug || '').slice(0, 200),
    String(input.cover || '').slice(0, 500),
    String(input.creatorName || '').slice(0, 120),
    Math.max(0, Number(input.weightG) || 0),
    Math.max(0, Math.floor(Number(input.printSeconds) || 0)),
    String(input.filamentsJson || '[]').slice(0, 10000),
    String(input.notes || '').slice(0, 500)
  );

  const row = db
    .prepare('SELECT * FROM favorites WHERE model_id = ?')
    .get(modelId) as Record<string, unknown>;
  return {
    id: Number(row.id),
    modelId: Number(row.model_id),
    profileId: row.profile_id !== null ? Number(row.profile_id) : null,
    title: String(row.title),
    slug: String(row.slug ?? ''),
    cover: String(row.cover ?? ''),
    creatorName: String(row.creator_name ?? ''),
    weightG: Number(row.weight_g ?? 0),
    printSeconds: Number(row.print_seconds ?? 0),
    filamentsJson: String(row.filaments_json ?? '[]'),
    notes: String(row.notes ?? ''),
    createdAt: String(row.created_at ?? ''),
  };
}

export function deleteFavoriteByModelId(modelId: number): boolean {
  const info = db.prepare('DELETE FROM favorites WHERE model_id = ?').run(modelId);
  return info.changes > 0;
}

export function listBasket(): BasketItem[] {
  const rows = db
    .prepare('SELECT * FROM print_basket ORDER BY created_at DESC, id DESC')
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: Number(r.id),
    modelId: Number(r.model_id),
    profileId: r.profile_id !== null ? Number(r.profile_id) : null,
    profileTitle: String(r.profile_title ?? ''),
    title: String(r.title),
    slug: String(r.slug ?? ''),
    cover: String(r.cover ?? ''),
    weightG: Number(r.weight_g ?? 0),
    printSeconds: Number(r.print_seconds ?? 0),
    filamentsJson: String(r.filaments_json ?? '[]'),
    quantity: Math.max(1, Number(r.quantity ?? 1)),
    createdAt: String(r.created_at ?? ''),
  }));
}

export function addToBasket(input: {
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
  const modelId = Math.floor(Number(input.modelId));
  const profileId = input.profileId ? Math.floor(Number(input.profileId)) : null;
  const qty = Math.max(1, Math.min(999, Math.floor(Number(input.quantity) || 1)));

  // If same model+profile exists, increment quantity
  const existing = db
    .prepare(
      profileId !== null
        ? 'SELECT * FROM print_basket WHERE model_id = ? AND profile_id = ?'
        : 'SELECT * FROM print_basket WHERE model_id = ? AND profile_id IS NULL'
    )
    .get(...(profileId !== null ? [modelId, profileId] : [modelId])) as Record<string, unknown> | undefined;

  if (existing) {
    const newQty = Math.min(999, Number(existing.quantity) + qty);
    db.prepare('UPDATE print_basket SET quantity = ? WHERE id = ?').run(newQty, Number(existing.id));
    const updated = db.prepare('SELECT * FROM print_basket WHERE id = ?').get(Number(existing.id)) as Record<string, unknown>;
    return {
      id: Number(updated.id),
      modelId: Number(updated.model_id),
      profileId: updated.profile_id !== null ? Number(updated.profile_id) : null,
      profileTitle: String(updated.profile_title ?? ''),
      title: String(updated.title),
      slug: String(updated.slug ?? ''),
      cover: String(updated.cover ?? ''),
      weightG: Number(updated.weight_g ?? 0),
      printSeconds: Number(updated.print_seconds ?? 0),
      filamentsJson: String(updated.filaments_json ?? '[]'),
      quantity: Number(updated.quantity ?? 1),
      createdAt: String(updated.created_at ?? ''),
    };
  }

  const res = db
    .prepare(`
      INSERT INTO print_basket (model_id, profile_id, profile_title, title, slug, cover, weight_g, print_seconds, filaments_json, quantity)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      modelId,
      profileId,
      String(input.profileTitle || '').slice(0, 160),
      String(input.title || '').slice(0, 200),
      String(input.slug || '').slice(0, 200),
      String(input.cover || '').slice(0, 500),
      Math.max(0, Number(input.weightG) || 0),
      Math.max(0, Math.floor(Number(input.printSeconds) || 0)),
      String(input.filamentsJson || '[]').slice(0, 10000),
      qty
    );

  const row = db
    .prepare('SELECT * FROM print_basket WHERE id = ?')
    .get(Number(res.lastInsertRowid)) as Record<string, unknown>;
  return {
    id: Number(row.id),
    modelId: Number(row.model_id),
    profileId: row.profile_id !== null ? Number(row.profile_id) : null,
    profileTitle: String(row.profile_title ?? ''),
    title: String(row.title),
    slug: String(row.slug ?? ''),
    cover: String(row.cover ?? ''),
    weightG: Number(row.weight_g ?? 0),
    printSeconds: Number(row.print_seconds ?? 0),
    filamentsJson: String(row.filaments_json ?? '[]'),
    quantity: Number(row.quantity ?? 1),
    createdAt: String(row.created_at ?? ''),
  };
}

export function updateBasketQuantity(id: number, quantity: number): BasketItem | null {
  const safeQty = Math.max(1, Math.min(999, Math.floor(Number(quantity) || 1)));
  const info = db.prepare('UPDATE print_basket SET quantity = ? WHERE id = ?').run(safeQty, id);
  if (info.changes === 0) return null;
  const row = db.prepare('SELECT * FROM print_basket WHERE id = ?').get(id) as Record<string, unknown>;
  return {
    id: Number(row.id),
    modelId: Number(row.model_id),
    profileId: row.profile_id !== null ? Number(row.profile_id) : null,
    profileTitle: String(row.profile_title ?? ''),
    title: String(row.title),
    slug: String(row.slug ?? ''),
    cover: String(row.cover ?? ''),
    weightG: Number(row.weight_g ?? 0),
    printSeconds: Number(row.print_seconds ?? 0),
    filamentsJson: String(row.filaments_json ?? '[]'),
    quantity: Number(row.quantity ?? 1),
    createdAt: String(row.created_at ?? ''),
  };
}

export function deleteBasketItem(id: number): boolean {
  return db.prepare('DELETE FROM print_basket WHERE id = ?').run(id).changes > 0;
}

export function clearBasket(): void {
  db.prepare('DELETE FROM print_basket').run();
}

const CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const CACHE_SCHEMA_VERSION = 3;

export function getCachedModel(modelId: number): MakerModel | null {
  const row = db
    .prepare('SELECT payload_json, cached_at FROM model_cache WHERE model_id = ?')
    .get(modelId) as { payload_json: string; cached_at: number } | undefined;
  if (!row) return null;
  if (Date.now() - row.cached_at > CACHE_TTL_MS) {
    return null;
  }
  try {
    const parsed = JSON.parse(row.payload_json) as { v?: number; model?: MakerModel };
    if (parsed.v !== CACHE_SCHEMA_VERSION || !parsed.model) {
      return null;
    }
    return parsed.model;
  } catch {
    return null;
  }
}

export function saveCachedModel(model: MakerModel): void {
  db.prepare(`
    INSERT INTO model_cache (model_id, payload_json, cached_at)
    VALUES (?, ?, ?)
    ON CONFLICT(model_id) DO UPDATE SET
      payload_json = excluded.payload_json,
      cached_at = excluded.cached_at
  `).run(model.id, JSON.stringify({ v: CACHE_SCHEMA_VERSION, model }), Date.now());
}

export function getCacheStats(): { cachedModels: number; dbPath: string } {
  const row = db.prepare('SELECT COUNT(*) as cnt FROM model_cache').get() as { cnt: number };
  return {
    cachedModels: row.cnt,
    dbPath: DB_PATH,
  };
}
