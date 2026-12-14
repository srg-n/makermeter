import type {
  CostBreakdown,
  CostConfig,
  CurrencyCode,
  FilamentCostLine,
  FilamentProfile,
  ModelFilament,
} from './types.ts';

export const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  TRY: '₺',
  USD: '$',
  EUR: '€',
};

export function convertFromTry(amountTry: number, config: CostConfig): number {
  if (config.currency === 'USD') {
    const rate = config.usdRate > 0 ? config.usdRate : 38;
    return amountTry / rate;
  }
  if (config.currency === 'EUR') {
    const rate = config.eurRate > 0 ? config.eurRate : 41;
    return amountTry / rate;
  }
  return amountTry;
}

export function convertToTry(amountDisplay: number, config: CostConfig): number {
  if (config.currency === 'USD') {
    const rate = config.usdRate > 0 ? config.usdRate : 38;
    return amountDisplay * rate;
  }
  if (config.currency === 'EUR') {
    const rate = config.eurRate > 0 ? config.eurRate : 41;
    return amountDisplay * rate;
  }
  return amountDisplay;
}

export function formatMoney(amount: number, currency: CurrencyCode): string {
  const symbol = CURRENCY_SYMBOLS[currency] ?? '₺';
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = safe.toLocaleString('tr-TR', {
    minimumFractionDigits: safe < 10 ? 2 : 1,
    maximumFractionDigits: 2,
  });
  return currency === 'TRY' ? `${formatted} ${symbol}` : `${symbol}${formatted}`;
}

export function formatGrams(grams: number): string {
  if (!Number.isFinite(grams) || grams <= 0) return '—';
  if (grams >= 1000) {
    return `${(grams / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 2 })} kg`;
  }
  return `${Math.round(grams).toLocaleString('tr-TR')} g`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) return `${mins} dk`;
  if (mins === 0) return `${hours} sa`;
  return `${hours} sa ${mins} dk`;
}

export function formatCompactNumber(num: number): string {
  if (!Number.isFinite(num)) return '0';
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace('.', ',')}M`;
  if (num >= 10_000) return `${Math.round(num / 1000)}B`;
  if (num >= 1_000) return `${(num / 1000).toFixed(1).replace('.', ',')}B`;
  return num.toLocaleString('tr-TR');
}

function normalizeMaterial(raw: string): string {
  const upper = (raw || 'PLA').toUpperCase().trim();
  if (upper.includes('PETG')) return 'PETG';
  if (upper.includes('TPU') || upper.includes('FLEX')) return 'TPU';
  if (upper.includes('ABS')) return 'ABS';
  if (upper.includes('ASA')) return 'ASA';
  if (upper.includes('PLA-CF') || upper.includes('CF')) return 'PLA-CF';
  if (upper.includes('SILK')) return 'SILK PLA';
  if (upper.includes('MATTE')) return 'MATTE PLA';
  if (upper.includes('PLA+')) return 'PLA+';
  if (upper.includes('PLA')) return 'PLA';
  return upper;
}

export function resolveProfileForMaterial(
  materialRaw: string,
  profiles: FilamentProfile[],
  config: CostConfig
): FilamentProfile {
  const fallback: FilamentProfile =
    profiles.find((p) => p.id === config.activeProfileId) ??
    profiles.find((p) => p.isDefault) ??
    profiles[0] ?? {
      id: 0,
      name: 'Standart PLA',
      material: 'PLA',
      brand: 'Genel',
      colorHex: '#00AE42',
      pricePerKgTry: 650,
      spoolWeightG: 1000,
      isDefault: true,
    };

  if (!config.autoMatchMaterial || !materialRaw) {
    return fallback;
  }

  const normalized = normalizeMaterial(materialRaw);
  const exact = profiles.find((p) => normalizeMaterial(p.material) === normalized);
  if (exact) return exact;

  // Fallback to base family (e.g., Matte PLA -> PLA)
  if (normalized.includes('PLA')) {
    const pla = profiles.find((p) => normalizeMaterial(p.material) === 'PLA');
    if (pla) return pla;
  }
  return fallback;
}

export function calculatePrintCost(params: {
  weightG: number;
  printSeconds: number;
  filaments?: ModelFilament[];
  config: CostConfig;
  profiles: FilamentProfile[];
  quantity?: number;
}): CostBreakdown {
  const qty = Math.max(1, Math.floor(params.quantity ?? 1));
  const { config, profiles } = params;
  const rawWeight = Math.max(0, Number(params.weightG) || 0);
  const rawSeconds = Math.max(0, Number(params.printSeconds) || 0);
  const printHours = (rawSeconds / 3600) * qty;

  const wasteRatio = Math.max(0, Number(config.wastePercent) || 0) / 100;
  const profitRatio = Math.max(0, Number(config.profitMarginPercent) || 0) / 100;
  const kwhRate = Math.max(0, Number(config.electricityPriceKwh) || 0);
  const watts = Math.max(0, Number(config.printerPowerWatts) || 0);
  const hourlyWear = Math.max(0, Number(config.hourlyWearTry) || 0);

  const filamentLines: FilamentCostLine[] = [];
  let filamentCostTry = 0;
  let totalLineGrams = 0;

  const validFilaments = (params.filaments ?? []).filter((f) => Number(f.usedG) > 0);

  if (validFilaments.length > 0) {
    for (const fil of validFilaments) {
      const profile = resolveProfileForMaterial(fil.type, profiles, config);
      const spoolWeight = profile.spoolWeightG > 0 ? profile.spoolWeightG : 1000;
      const pricePerGram = profile.pricePerKgTry / spoolWeight;
      const grams = Number(fil.usedG) * qty;
      const lineCost = grams * pricePerGram;
      totalLineGrams += grams;
      filamentCostTry += lineCost;
      filamentLines.push({
        material: fil.type || profile.material,
        color: fil.color || profile.colorHex || '#00AE42',
        grams,
        matchedProfileName: profile.name,
        pricePerKgTry: profile.pricePerKgTry,
        pricePerGramTry: pricePerGram,
        costTry: lineCost,
      });
    }
  }

  const baseWeightG = rawWeight > 0 ? rawWeight * qty : totalLineGrams;

  // If line weights sum significantly less/more than reported total weight, scale smoothly or use fallback profile
  if (filamentLines.length === 0 && baseWeightG > 0) {
    const activeProfile = resolveProfileForMaterial('', profiles, config);
    const spoolWeight = activeProfile.spoolWeightG > 0 ? activeProfile.spoolWeightG : 1000;
    const pricePerGram = activeProfile.pricePerKgTry / spoolWeight;
    filamentCostTry = baseWeightG * pricePerGram;
    filamentLines.push({
      material: activeProfile.material,
      color: activeProfile.colorHex || '#00AE42',
      grams: baseWeightG,
      matchedProfileName: activeProfile.name,
      pricePerKgTry: activeProfile.pricePerKgTry,
      pricePerGramTry: pricePerGram,
      costTry: filamentCostTry,
    });
  } else if (totalLineGrams > 0 && baseWeightG > 0 && Math.abs(totalLineGrams - baseWeightG) > 2) {
    // Reconcile line totals with instance weight if slicer reported slightly different sum
    const scale = baseWeightG / totalLineGrams;
    filamentCostTry = 0;
    for (const line of filamentLines) {
      line.grams = Number((line.grams * scale).toFixed(1));
      line.costTry = line.grams * line.pricePerGramTry;
      filamentCostTry += line.costTry;
    }
  }

  const wasteGrams = baseWeightG * wasteRatio;
  const effectiveWeightG = baseWeightG + wasteGrams;
  const wasteCostTry = filamentCostTry * wasteRatio;
  const electricityCostTry = (watts / 1000) * printHours * kwhRate;
  const wearCostTry = printHours * hourlyWear;

  const productionCostTry = filamentCostTry + wasteCostTry + electricityCostTry + wearCostTry;
  const profitTry = productionCostTry * profitRatio;
  const salePriceTry = productionCostTry + profitTry;

  const effectivePricePerGramTry = baseWeightG > 0 ? filamentCostTry / baseWeightG : 0;
  const effectivePricePerKgTry = effectivePricePerGramTry * 1000;

  return {
    baseWeightG,
    effectiveWeightG,
    wasteGrams,
    printHours,
    filamentCostTry,
    wasteCostTry,
    electricityCostTry,
    wearCostTry,
    productionCostTry,
    profitTry,
    salePriceTry,
    productionCostDisplay: convertFromTry(productionCostTry, config),
    salePriceDisplay: convertFromTry(salePriceTry, config),
    filamentCostDisplay: convertFromTry(filamentCostTry, config),
    wasteCostDisplay: convertFromTry(wasteCostTry, config),
    electricityCostDisplay: convertFromTry(electricityCostTry, config),
    wearCostDisplay: convertFromTry(wearCostTry, config),
    profitDisplay: convertFromTry(profitTry, config),
    currency: config.currency,
    currencySymbol: CURRENCY_SYMBOLS[config.currency] ?? '₺',
    effectivePricePerKgTry,
    effectivePricePerGramTry,
    filamentLines,
  };
}
