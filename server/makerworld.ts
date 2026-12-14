import { getCachedModel, saveCachedModel } from './db.ts';
import type {
  MakerModel,
  ModelFilament,
  ModelPlate,
  ModelPrintProfile,
} from '../src/lib/types.ts';

const BAMBU_API_BASE = 'https://api.bambulab.com/v1';

const COMMON_HEADERS: Record<string, string> = {
  accept: 'application/json',
  'accept-language': 'en-US,en;q=0.9',
  'user-agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  origin: 'https://makerworld.com',
  referer: 'https://makerworld.com/en/search/models',
};

export const ALLOWED_IMAGE_HOSTS = new Set([
  'makerworld.bblmw.com',
  'public-cdn.bblmw.com',
  'cdn.bblmw.com',
]);

export function isAllowedExternalImageUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    if (!ALLOWED_IMAGE_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    return parsed;
  } catch {
    return null;
  }
}

export const MAKERWORLD_CATEGORIES = [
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

export const ORDER_BY_MAP: Record<string, string> = {
  hotScore: 'hotScore',
  downloadCount: 'downloadCount',
  likeCount: 'likeCount',
  createTime: 'createTime',
  printCount: 'printCount',
  score: 'score',
};

function sanitizeImageUrl(url: unknown): string {
  if (typeof url !== 'string' || !url.trim()) return '';
  const trimmed = url.trim();
  if (isAllowedExternalImageUrl(trimmed)) {
    return trimmed;
  }
  return '';
}

function parseFilamentsFromRaw(rawList: unknown): ModelFilament[] {
  if (!Array.isArray(rawList)) return [];
  const result: ModelFilament[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const usedG = Number(obj.usedG ?? obj.used_g ?? 0);
    const usedM = Number(obj.usedM ?? obj.used_m ?? 0);
    const type = String(obj.type ?? 'PLA').trim() || 'PLA';
    const rawColor = String(obj.color ?? '#00AE42').trim();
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

function parseProfile(inst: Record<string, unknown>): ModelPrintProfile {
  const ext = (inst.extention ?? inst.extension ?? {}) as Record<string, unknown>;
  const modelInfo = (ext.modelInfo ?? {}) as Record<string, unknown>;
  const compatibility = (modelInfo.compatibility ?? {}) as Record<string, unknown>;

  const rawPlates = Array.isArray(modelInfo.plates) ? modelInfo.plates : [];
  const plates: ModelPlate[] = rawPlates.map((p, idx) => {
    const pObj = (p ?? {}) as Record<string, unknown>;
    const thumbObj = (pObj.thumbnail ?? {}) as Record<string, unknown>;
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
    // Aggregate filaments from plates
    const byKey = new Map<string, ModelFilament>();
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

function buildMakerModelFromDetail(detail: Record<string, unknown>, fallbackHit?: Record<string, unknown>): MakerModel {
  const id = Number(detail.id ?? fallbackHit?.id ?? 0);
  const slug = String(detail.slug ?? fallbackHit?.slug ?? '').replace(/[^a-zA-Z0-9-_]/g, '');
  const title = String(detail.title || detail.titleTranslated || fallbackHit?.title || `Model #${id}`);
  const cover = sanitizeImageUrl(detail.coverUrl ?? detail.cover ?? fallbackHit?.cover);

  const designExt = (detail.designExtension ?? {}) as Record<string, unknown>;
  const designPictures = Array.isArray(designExt.design_pictures)
    ? designExt.design_pictures
    : [];

  const gallerySet = new Set<string>();
  if (cover) gallerySet.add(cover);
  for (const pic of designPictures) {
    if (pic && typeof pic === 'object') {
      const url = sanitizeImageUrl((pic as Record<string, unknown>).url);
      if (url) gallerySet.add(url);
    }
  }

  const rawInstances = Array.isArray(detail.instances) ? detail.instances : [];
  const profiles: ModelPrintProfile[] = rawInstances
    .filter((i): i is Record<string, unknown> => Boolean(i && typeof i === 'object'))
    .map(parseProfile);

  for (const prof of profiles.slice(0, 4)) {
    if (prof.cover) gallerySet.add(prof.cover);
  }

  const defaultInstanceId = Number(detail.defaultInstanceId ?? 0);
  const primaryProfile =
    profiles.find((p) => p.id === defaultInstanceId) ??
    profiles.find((p) => p.weightG > 0) ??
    profiles[0];

  const materialsSet = new Set<string>();
  const colorsSet = new Set<string>();
  const printersSet = new Set<string>();
  const nozzlesSet = new Set<number>();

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

  const creatorRaw = (detail.designCreator ?? fallbackHit?.designCreator ?? {}) as Record<string, unknown>;
  const tagsRaw = Array.isArray(detail.tags)
    ? detail.tags
    : Array.isArray(fallbackHit?.tags)
      ? fallbackHit.tags
      : [];

  const decodeHtmlEntities = (text: string): string =>
    text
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

  const rawSummary = String(detail.summary ?? detail.summaryTranslated ?? '');
  const summaryPlain = decodeHtmlEntities(
    rawSummary
      .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '')
      .replace(/<a\s+[^>]*href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_m, href: string, inner: string) => {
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

  const dedupedTags: string[] = [];
  const seenTagLower = new Set<string>();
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
    filamentCount: primaryProfile?.filaments.length || (primaryProfile && primaryProfile.weightG > 0 ? 1 : 0),
    materials: materialsSet.size > 0 ? Array.from(materialsSet) : ['PLA'],
    colors: colorsSet.size > 0 ? Array.from(colorsSet) : ['#00AE42'],
    printerModels: Array.from(printersSet),
    nozzleDiameters: Array.from(nozzlesSet),
    filaments: primaryProfile?.filaments ?? [],
    profiles,
    hydrated: true,
  };
}

function buildSkeletonModelFromHit(hit: Record<string, unknown>): MakerModel {
  const id = Number(hit.id ?? 0);
  const slug = String(hit.slug ?? '').replace(/[^a-zA-Z0-9-_]/g, '');
  const cover = sanitizeImageUrl(hit.cover);
  const creatorRaw = (hit.designCreator ?? {}) as Record<string, unknown>;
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

async function fetchJsonWithTimeout(url: string, timeoutMs = 8000): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      headers: COMMON_HEADERS,
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`MakerWorld API HTTP ${response.status}`);
    }
    return (await response.json()) as Record<string, unknown>;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchModelDetail(modelId: number, fallbackHit?: Record<string, unknown>): Promise<MakerModel> {
  const cached = getCachedModel(modelId);
  if (cached) {
    return cached;
  }

  const url = `${BAMBU_API_BASE}/design-service/design/${encodeURIComponent(String(modelId))}?handle=en`;
  const detail = await fetchJsonWithTimeout(url, 8000);
  const model = buildMakerModelFromDetail(detail, fallbackHit);
  saveCachedModel(model);
  return model;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function runWorker(): Promise<void> {
    while (nextIndex < items.length) {
      const idx = nextIndex++;
      results[idx] = await worker(items[idx]);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => runWorker());
  await Promise.all(workers);
  return results;
}

export async function searchMakerWorldModels(params: {
  q?: string;
  category?: string;
  orderBy?: string;
  limit?: number;
  offset?: number;
  hydrate?: boolean;
}): Promise<{ total: number; models: MakerModel[]; source: 'live' | 'cache' }> {
  const limit = Math.min(30, Math.max(1, Number(params.limit) || 16));
  const offset = Math.max(0, Number(params.offset) || 0);
  const orderBy = ORDER_BY_MAP[params.orderBy ?? 'hotScore'] ?? 'hotScore';

  const sp = new URLSearchParams();
  if (params.q && params.q.trim()) {
    sp.set('keyword', params.q.trim());
  }
  if (params.category && /^\d+$/.test(params.category.trim())) {
    sp.set('categories', params.category.trim());
  }
  sp.set('orderBy', orderBy);
  sp.set('limit', String(limit));
  sp.set('offset', String(offset));

  const searchUrl = `${BAMBU_API_BASE}/search-service/select/design2?${sp.toString()}`;
  const raw = await fetchJsonWithTimeout(searchUrl, 10000);

  const total = Number(raw.total ?? 0);
  const rawHits = Array.isArray(raw.hits)
    ? raw.hits.filter((h): h is Record<string, unknown> => Boolean(h && typeof h === 'object'))
    : [];

  if (params.hydrate === false) {
    return {
      total,
      models: rawHits.map(buildSkeletonModelFromHit),
      source: 'live',
    };
  }

  let cacheHits = 0;
  const hydrated = await mapWithConcurrency(rawHits, 6, async (hit) => {
    const id = Number(hit.id ?? 0);
    if (!id) return buildSkeletonModelFromHit(hit);
    const cached = getCachedModel(id);
    if (cached) {
      cacheHits++;
      return cached;
    }
    try {
      return await fetchModelDetail(id, hit);
    } catch {
      return buildSkeletonModelFromHit(hit);
    }
  });

  return {
    total,
    models: hydrated,
    source: cacheHits === rawHits.length && rawHits.length > 0 ? 'cache' : 'live',
  };
}
