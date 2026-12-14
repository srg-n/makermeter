export type CurrencyCode = 'TRY' | 'USD' | 'EUR';

export interface FilamentProfile {
  id: number;
  name: string;
  material: string; // PLA, PETG, ABS, TPU, ASA, PLA-CF, Matte PLA, Silk PLA, etc.
  brand: string;
  colorHex: string;
  pricePerKgTry: number;
  spoolWeightG: number;
  isDefault: boolean;
  createdAt?: string;
}

export interface CostConfig {
  id: number;
  electricityPriceKwh: number; // TL / kWh
  printerPowerWatts: number; // W (e.g., 120W average for A1/P1S/X1C)
  wastePercent: number; // % (supports, purge tower, failure buffer)
  hourlyWearTry: number; // TL / hour printer maintenance/depreciation
  profitMarginPercent: number; // % markup for recommended sale price
  currency: CurrencyCode;
  usdRate: number; // TRY per 1 USD
  eurRate: number; // TRY per 1 EUR
  activeProfileId: number;
  autoMatchMaterial: boolean; // Auto-match PLA/PETG/ABS/TPU from model filament list
  updatedAt?: string;
}

export interface ModelFilament {
  type: string;
  color: string;
  usedG: number;
  usedM: number;
}

export interface ModelPlate {
  index: number;
  name: string;
  weightG: number;
  printSeconds: number;
  thumbnail: string;
  filaments: ModelFilament[];
}

export interface ModelPrintProfile {
  id: number;
  title: string;
  weightG: number;
  printSeconds: number;
  cover: string;
  nozzleDiameter: number;
  printerModel: string;
  filaments: ModelFilament[];
  plates: ModelPlate[];
  downloadCount: number;
  printCount: number;
  score: number;
}

export interface ModelCreator {
  name: string;
  handle: string;
  avatar: string;
  certificated?: boolean;
}

export interface MakerModel {
  id: number;
  title: string;
  slug: string;
  url: string;
  cover: string;
  gallery: string[];
  summary: string;
  tags: string[];
  license: string;
  createTime: string;
  likeCount: number;
  downloadCount: number;
  printCount: number;
  collectionCount: number;
  commentCount: number;
  boostCount: number;
  isPrintable: boolean;
  isOfficial: boolean;
  isExclusive: boolean;
  creator: ModelCreator;
  defaultProfileId: number | null;
  weightG: number;
  printSeconds: number;
  plateCount: number;
  filamentCount: number;
  materials: string[];
  colors: string[];
  printerModels: string[];
  nozzleDiameters: number[];
  filaments: ModelFilament[];
  profiles: ModelPrintProfile[];
  hydrated: boolean;
}

export interface FilamentCostLine {
  material: string;
  color: string;
  grams: number;
  matchedProfileName: string;
  pricePerKgTry: number;
  pricePerGramTry: number;
  costTry: number;
}

export interface CostBreakdown {
  baseWeightG: number;
  effectiveWeightG: number;
  wasteGrams: number;
  printHours: number;
  filamentCostTry: number;
  wasteCostTry: number;
  electricityCostTry: number;
  wearCostTry: number;
  productionCostTry: number;
  profitTry: number;
  salePriceTry: number;
  productionCostDisplay: number;
  salePriceDisplay: number;
  filamentCostDisplay: number;
  wasteCostDisplay: number;
  electricityCostDisplay: number;
  wearCostDisplay: number;
  profitDisplay: number;
  currency: CurrencyCode;
  currencySymbol: string;
  effectivePricePerKgTry: number;
  effectivePricePerGramTry: number;
  filamentLines: FilamentCostLine[];
}

export interface FavoriteItem {
  id: number;
  modelId: number;
  profileId: number | null;
  title: string;
  slug: string;
  cover: string;
  creatorName: string;
  weightG: number;
  printSeconds: number;
  filamentsJson: string;
  notes: string;
  createdAt: string;
}

export interface BasketItem {
  id: number;
  modelId: number;
  profileId: number | null;
  profileTitle: string;
  title: string;
  slug: string;
  cover: string;
  weightG: number;
  printSeconds: number;
  filamentsJson: string;
  quantity: number;
  createdAt: string;
}

export interface SearchQueryParams {
  q: string;
  category: string;
  orderBy: string;
  sort: string;
  limit: number;
  offset: number;
  printer: string;
  nozzle: string;
  multicolor: 'all' | 'single' | 'multi';
  maxGrams: number | null;
  maxMinutes: number | null;
  maxCost: number | null;
  printableOnly: boolean;
}

export interface SearchResponse {
  total: number;
  returned: number;
  offset: number;
  limit: number;
  source: 'live' | 'cache';
  hits: Array<MakerModel & { cost: CostBreakdown }>;
}
