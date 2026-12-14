<script lang="ts">
  import { getImageSrc } from '../lib/api.ts';
  import {
    calculatePrintCost,
    convertFromTry,
    formatDuration,
    formatGrams,
    formatMoney,
  } from '../lib/costEngine.ts';
  import type {
    BasketItem,
    CostConfig,
    FilamentProfile,
    ModelFilament,
  } from '../lib/types.ts';
  import Icon from './Icon.svelte';

  interface Props {
    open: boolean;
    items: BasketItem[];
    config: CostConfig;
    profiles: FilamentProfile[];
    onClose: () => void;
    onUpdateQty: (id: number, qty: number) => void;
    onRemoveItem: (id: number) => void;
    onClearBasket: () => void;
    onOpenModelById: (modelId: number) => void;
  }

  let {
    open,
    items,
    config,
    profiles,
    onClose,
    onUpdateQty,
    onRemoveItem,
    onClearBasket,
    onOpenModelById,
  }: Props = $props();

  function parseFilaments(jsonStr: string): ModelFilament[] {
    try {
      const parsed = JSON.parse(jsonStr);
      return Array.isArray(parsed) ? (parsed as ModelFilament[]) : [];
    } catch {
      return [];
    }
  }

  const lineCalculations = $derived(
    items.map((item) => ({
      item,
      cost: calculatePrintCost({
        weightG: item.weightG,
        printSeconds: item.printSeconds,
        filaments: parseFilaments(item.filamentsJson),
        config,
        profiles,
        quantity: item.quantity,
      }),
    }))
  );

  const totals = $derived.by(() => {
    let totalPieces = 0;
    let totalBaseG = 0;
    let totalEffectiveG = 0;
    let totalSeconds = 0;
    let totalFilamentTry = 0;
    let totalWasteTry = 0;
    let totalElecTry = 0;
    let totalWearTry = 0;
    let totalProdTry = 0;
    let totalSaleTry = 0;

    for (const row of lineCalculations) {
      totalPieces += row.item.quantity;
      totalBaseG += row.cost.baseWeightG;
      totalEffectiveG += row.cost.effectiveWeightG;
      totalSeconds += row.item.printSeconds * row.item.quantity;
      totalFilamentTry += row.cost.filamentCostTry;
      totalWasteTry += row.cost.wasteCostTry;
      totalElecTry += row.cost.electricityCostTry;
      totalWearTry += row.cost.wearCostTry;
      totalProdTry += row.cost.productionCostTry;
      totalSaleTry += row.cost.salePriceTry;
    }

    return {
      totalPieces,
      totalBaseG,
      totalEffectiveG,
      spoolsNeeded: totalEffectiveG / 1000,
      totalSeconds,
      totalFilamentDisplay: convertFromTry(totalFilamentTry, config),
      totalWasteDisplay: convertFromTry(totalWasteTry, config),
      totalElecDisplay: convertFromTry(totalElecTry, config),
      totalWearDisplay: convertFromTry(totalWearTry, config),
      totalProdDisplay: convertFromTry(totalProdTry, config),
      totalSaleDisplay: convertFromTry(totalSaleTry, config),
      totalProfitDisplay: convertFromTry(totalSaleTry - totalProdTry, config),
    };
  });
</script>

{#if open}
  <div
    class="fixed inset-0 z-50 flex justify-end bg-black/80 backdrop-blur-sm"
    role="dialog"
    aria-modal="true"
    aria-label="Baskı Sepeti"
  >
    <button
      type="button"
      onclick={onClose}
      aria-label="Sepeti kapat"
      class="hidden sm:block flex-1 cursor-default"
    ></button>

    <div class="w-full sm:w-[460px] max-w-full h-full bg-[#0A0B0D] sm:border-l border-[#1E2229] flex flex-col">
      <!-- Header -->
      <div class="h-14 shrink-0 px-5 border-b border-[#1E2229] bg-black flex items-center justify-between gap-2">
        <div>
          <h2 class="font-display text-base font-semibold text-white">Baskı Sepeti</h2>
          <p class="text-xs text-[#7C8594]">Toplu üretim gramaj ve maliyet hesabı</p>
        </div>
        <div class="flex items-center gap-2">
          {#if items.length > 0}
            <button
              type="button"
              onclick={onClearBasket}
              class="min-h-[36px] px-2.5 rounded-lg border border-[#1E2229] text-xs text-[#8C95A6] hover:text-red-400 hover:border-red-500/40 cursor-pointer"
            >
              Temizle
            </button>
          {/if}
          <button
            type="button"
            onclick={onClose}
            aria-label="Sepeti kapat"
            class="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[#1E2229] text-[#B4BCC8] hover:text-white cursor-pointer"
          >
            <Icon name="x" size={18} />
          </button>
        </div>
      </div>

      <!-- Items List -->
      <div class="flex-1 overflow-y-auto px-5 py-4 space-y-3">
        {#if lineCalculations.length === 0}
          <div class="py-16 text-center space-y-3">
            <div class="mx-auto h-12 w-12 rounded-xl border border-[#1E2229] bg-black flex items-center justify-center text-[#7C8594]">
              <Icon name="shopping-bag" size={22} />
            </div>
            <p class="text-sm font-medium text-white">Baskı sepetiniz boş</p>
            <p class="text-xs text-[#7C8594] max-w-xs mx-auto">
              Birden fazla 3D modeli sepete ekleyerek toplam kaç makara filament harcanacağını ve toplu satış fiyatını tek ekranda görün.
            </p>
          </div>
        {:else}
          {#each lineCalculations as { item, cost } (item.id)}
            <div class="p-3 rounded-xl border border-[#1E2229] bg-black flex gap-3">
              <button
                type="button"
                onclick={() => {
                  onClose();
                  onOpenModelById(item.modelId);
                }}
                class="h-16 w-20 shrink-0 rounded-lg overflow-hidden bg-[#111317] border border-[#1E2229] cursor-pointer"
              >
                {#if item.cover}
                  <img
                    src={getImageSrc(item.cover)}
                    alt={item.title}
                    referrerpolicy="no-referrer"
                    class="w-full h-full object-cover"
                  />
                {:else}
                  <div class="w-full h-full flex items-center justify-center text-[#2B313B]">
                    <Icon name="cube" size={20} />
                  </div>
                {/if}
              </button>

              <div class="flex-1 min-w-0 flex flex-col justify-between gap-2">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <button
                      type="button"
                      onclick={() => {
                        onClose();
                        onOpenModelById(item.modelId);
                      }}
                      class="text-left text-xs font-semibold text-white hover:text-[#00AE42] line-clamp-1 cursor-pointer"
                    >
                      {item.title}
                    </button>
                    <p class="text-[11px] text-[#7C8594] truncate mt-0.5">
                      {formatGrams(cost.effectiveWeightG)} · {formatDuration(item.printSeconds * item.quantity)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onclick={() => onRemoveItem(item.id)}
                    aria-label="Sepetten çıkar"
                    class="min-h-[32px] min-w-[32px] flex items-center justify-center text-[#7C8594] hover:text-red-400 cursor-pointer"
                  >
                    <Icon name="trash" size={14} />
                  </button>
                </div>

                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-1 rounded-lg border border-[#1E2229] bg-[#0A0B0D] p-0.5">
                    <button
                      type="button"
                      onclick={() => onUpdateQty(item.id, Math.max(1, item.quantity - 1))}
                      aria-label="Adet azalt"
                      class="h-7 w-7 flex items-center justify-center text-[#B4BCC8] hover:text-white cursor-pointer"
                    >
                      <Icon name="minus" size={12} />
                    </button>
                    <span class="w-7 text-center font-mono text-xs tabular-nums text-white">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onclick={() => onUpdateQty(item.id, item.quantity + 1)}
                      aria-label="Adet artır"
                      class="h-7 w-7 flex items-center justify-center text-[#B4BCC8] hover:text-white cursor-pointer"
                    >
                      <Icon name="plus" size={12} />
                    </button>
                  </div>

                  <div class="text-right font-mono tabular-nums">
                    <span class="text-xs font-semibold text-white">
                      {formatMoney(cost.productionCostDisplay, config.currency)}
                    </span>
                    <span class="block text-[11px] text-[#00AE42]">
                      Satış {formatMoney(cost.salePriceDisplay, config.currency)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          {/each}
        {/if}
      </div>

      <!-- Grand Total Footer -->
      {#if items.length > 0}
        <div class="shrink-0 px-5 py-4 border-t border-[#1E2229] bg-black space-y-3">
          <div class="grid grid-cols-3 gap-2 text-xs pb-3 border-b border-[#1E2229]">
            <div>
              <span class="block text-[#7C8594]">Toplam Parça</span>
              <span class="font-mono font-semibold tabular-nums text-white mt-0.5 block">
                {totals.totalPieces} adet
              </span>
            </div>
            <div>
              <span class="block text-[#7C8594]">Toplam Filament</span>
              <span class="font-mono font-semibold tabular-nums text-white mt-0.5 block">
                {formatGrams(totals.totalEffectiveG)} ({totals.spoolsNeeded.toFixed(2)} kg)
              </span>
            </div>
            <div class="text-right">
              <span class="block text-[#7C8594]">Toplam Süre</span>
              <span class="font-mono font-semibold tabular-nums text-white mt-0.5 block">
                {formatDuration(totals.totalSeconds)}
              </span>
            </div>
          </div>

          <div class="space-y-1.5 text-xs">
            <div class="flex justify-between text-[#8C95A6]">
              <span>Filament + Fire (%{config.wastePercent})</span>
              <span class="font-mono tabular-nums text-white">
                {formatMoney(totals.totalFilamentDisplay + totals.totalWasteDisplay, config.currency)}
              </span>
            </div>
            <div class="flex justify-between text-[#8C95A6]">
              <span>Elektrik + Yazıcı Yıpranma</span>
              <span class="font-mono tabular-nums text-white">
                {formatMoney(totals.totalElecDisplay + totals.totalWearDisplay, config.currency)}
              </span>
            </div>
            <div class="flex justify-between text-sm font-semibold pt-2 border-t border-[#1E2229]">
              <span class="text-white">Toplam Üretim Maliyeti</span>
              <span class="font-mono tabular-nums text-white">
                {formatMoney(totals.totalProdDisplay, config.currency)}
              </span>
            </div>
            <div class="flex justify-between text-base font-bold">
              <span class="text-[#00AE42]">Önerilen Toplam Satış</span>
              <span class="font-mono tabular-nums text-[#00AE42]">
                {formatMoney(totals.totalSaleDisplay, config.currency)}
              </span>
            </div>
          </div>
        </div>
      {/if}
    </div>
  </div>
{/if}
