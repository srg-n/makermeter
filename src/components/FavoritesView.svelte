<script lang="ts">
  import { getImageSrc } from '../lib/api.ts';
  import {
    calculatePrintCost,
    formatDuration,
    formatGrams,
    formatMoney,
  } from '../lib/costEngine.ts';
  import type {
    CostConfig,
    FavoriteItem,
    FilamentProfile,
    ModelFilament,
  } from '../lib/types.ts';
  import Icon from './Icon.svelte';

  interface Props {
    favorites: FavoriteItem[];
    config: CostConfig;
    profiles: FilamentProfile[];
    basketModelIds: Set<number>;
    onOpenModelById: (modelId: number) => void;
    onRemoveFavorite: (modelId: number) => void;
    onToggleFavoriteBasket: (fav: FavoriteItem) => void;
    onGoDiscover: () => void;
  }

  let {
    favorites,
    config,
    profiles,
    basketModelIds,
    onOpenModelById,
    onRemoveFavorite,
    onToggleFavoriteBasket,
    onGoDiscover,
  }: Props = $props();

  function parseFilaments(jsonStr: string): ModelFilament[] {
    try {
      const parsed = JSON.parse(jsonStr);
      return Array.isArray(parsed) ? (parsed as ModelFilament[]) : [];
    } catch {
      return [];
    }
  }
</script>

<div class="max-w-6xl mx-auto px-4 lg:px-8 py-6 space-y-6">
  <div class="flex flex-wrap items-end justify-between gap-3">
    <div>
      <h1 class="font-display text-2xl font-bold text-white">Favori Modeller</h1>
      <p class="text-sm text-[#8C95A6] mt-1">
        Kaydettiğiniz modellerin maliyeti güncel filament ve elektrik ayarlarınıza göre otomatik güncellenir.
      </p>
    </div>
    {#if favorites.length > 0}
      <span class="font-mono text-xs tabular-nums text-[#7C8594]">
        {favorites.length} kayıtlı model
      </span>
    {/if}
  </div>

  {#if favorites.length === 0}
    <div class="rounded-xl border border-[#1E2229] bg-[#0A0B0D] px-6 py-16 text-center space-y-4">
      <div class="mx-auto h-12 w-12 rounded-xl border border-[#1E2229] bg-black flex items-center justify-center text-[#7C8594]">
        <Icon name="heart" size={22} />
      </div>
      <div class="space-y-1">
        <h2 class="font-display text-base font-semibold text-white">Henüz favori modeliniz yok</h2>
        <p class="text-sm text-[#8C95A6] max-w-md mx-auto">
          Keşfet ekranında beğendiğiniz 3D modellerin üzerindeki kalp simgesine tıklayarak buraya kaydedebilir ve maliyetlerini takip edebilirsiniz.
        </p>
      </div>
      <button
        type="button"
        onclick={onGoDiscover}
        class="min-h-[44px] px-5 py-2 rounded-lg bg-[#00AE42] hover:bg-[#00C24A] text-black text-sm font-semibold transition-colors cursor-pointer"
      >
        Modelleri Keşfet
      </button>
    </div>
  {:else}
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {#each favorites as fav (fav.modelId)}
        {@const cost = calculatePrintCost({
          weightG: fav.weightG,
          printSeconds: fav.printSeconds,
          filaments: parseFilaments(fav.filamentsJson),
          config,
          profiles,
        })}
        {@const inBasket = basketModelIds.has(fav.modelId)}
        <article class="rounded-xl border bg-[#0A0B0D] overflow-hidden flex flex-col transition-colors {inBasket ? 'border-[#00AE42]/50' : 'border-[#1E2229]'}">
          <div
            role="button"
            tabindex="0"
            onclick={() => onOpenModelById(fav.modelId)}
            onkeydown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onOpenModelById(fav.modelId);
              }
            }}
            class="relative aspect-[16/10] bg-black overflow-hidden cursor-pointer"
          >
            {#if fav.cover}
              <img
                src={getImageSrc(fav.cover)}
                alt={fav.title}
                referrerpolicy="no-referrer"
                class="w-full h-full object-cover"
              />
            {:else}
              <div class="w-full h-full flex items-center justify-center text-[#2B313B]">
                <Icon name="cube" size={32} />
              </div>
            {/if}
            <div class="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/85 to-transparent"></div>
            <div class="absolute bottom-2 left-3 font-mono text-xs tabular-nums text-white/90">
              {formatGrams(fav.weightG)} · {formatDuration(fav.printSeconds)}
            </div>
          </div>

          <div class="p-4 flex-1 flex flex-col gap-3">
            <div>
              <button
                type="button"
                onclick={() => onOpenModelById(fav.modelId)}
                class="text-left font-display text-sm font-semibold text-white hover:text-[#00AE42] line-clamp-1 cursor-pointer"
              >
                {fav.title}
              </button>
              <p class="text-xs text-[#7C8594] mt-0.5 truncate">{fav.creatorName || 'MakerWorld'}</p>
            </div>

            <div class="pt-2.5 border-t border-[#1E2229] flex items-baseline justify-between">
              <div>
                <span class="block text-[11px] text-[#7C8594]">Üretim</span>
                <span class="font-mono text-base font-bold tabular-nums text-white">
                  {formatMoney(cost.productionCostDisplay, config.currency)}
                </span>
              </div>
              <div class="text-right">
                <span class="block text-[11px] text-[#7C8594]">Satış (+%{config.profitMarginPercent})</span>
                <span class="font-mono text-base font-bold tabular-nums text-[#00AE42]">
                  {formatMoney(cost.salePriceDisplay, config.currency)}
                </span>
              </div>
            </div>

            <div class="mt-auto pt-2 flex items-center gap-2">
              <button
                type="button"
                onclick={() => onToggleFavoriteBasket(fav)}
                aria-pressed={inBasket}
                title={inBasket ? 'Sepetten çıkarmak için tıklayın' : 'Baskı sepetine ekle'}
                class="flex-1 min-h-[40px] px-3 rounded-lg border text-xs transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer {inBasket
                  ? 'border-[#00AE42] bg-[#00AE42] hover:bg-[#00C24A] text-black font-semibold'
                  : 'border-[#1E2229] bg-[#111317] hover:border-[#00AE42]/60 text-white font-medium'}"
              >
                <Icon name={inBasket ? 'check' : 'plus'} size={14} />
                <span>{inBasket ? 'Sepette' : 'Sepete Ekle'}</span>
              </button>
              <button
                type="button"
                onclick={() => onRemoveFavorite(fav.modelId)}
                aria-label="Favoriden kaldır"
                class="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[#1E2229] bg-black text-[#7C8594] hover:text-red-400 hover:border-red-500/40 cursor-pointer"
              >
                <Icon name="trash" size={15} />
              </button>
            </div>
          </div>
        </article>
      {/each}
    </div>
  {/if}
</div>
