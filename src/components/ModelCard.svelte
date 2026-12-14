<script lang="ts">
  import { getImageSrc } from '../lib/api.ts';
  import {
    calculatePrintCost,
    formatCompactNumber,
    formatDuration,
    formatGrams,
    formatMoney,
  } from '../lib/costEngine.ts';
  import type { CostConfig, FilamentProfile, MakerModel } from '../lib/types.ts';
  import Icon from './Icon.svelte';

  interface Props {
    model: MakerModel;
    config: CostConfig;
    profiles: FilamentProfile[];
    isFavorite: boolean;
    isInBasket: boolean;
    onOpenDetail: (model: MakerModel) => void;
    onToggleFavorite: (model: MakerModel) => void;
    onToggleBasket: (model: MakerModel) => void;
  }

  let {
    model,
    config,
    profiles,
    isFavorite,
    isInBasket,
    onOpenDetail,
    onToggleFavorite,
    onToggleBasket,
  }: Props = $props();

  let activeImgIdx = $state(0);
  let imgFailed = $state(false);

  const galleryImages = $derived(
    model.gallery && model.gallery.length > 0
      ? model.gallery
      : model.cover
        ? [model.cover]
        : []
  );

  const currentImageUrl = $derived(
    galleryImages[activeImgIdx] ? getImageSrc(galleryImages[activeImgIdx]) : ''
  );

  // Recalculated live on every slider / price change with zero network delay
  const liveCost = $derived(
    calculatePrintCost({
      weightG: model.weightG,
      printSeconds: model.printSeconds,
      filaments: model.filaments,
      config,
      profiles,
    })
  );

  function cycleImage(delta: number, e: MouseEvent) {
    e.stopPropagation();
    if (galleryImages.length <= 1) return;
    imgFailed = false;
    activeImgIdx = (activeImgIdx + delta + galleryImages.length) % galleryImages.length;
  }

  function handleBasketClick(e: MouseEvent) {
    e.stopPropagation();
    onToggleBasket(model);
  }

  function handleFavClick(e: MouseEvent) {
    e.stopPropagation();
    onToggleFavorite(model);
  }
</script>

<article
  class="group flex flex-col bg-[#0A0B0D] border rounded-xl overflow-hidden transition-colors {isInBasket
    ? 'border-[#00AE42]/50 hover:border-[#00AE42]/80'
    : 'border-[#1E2229] hover:border-[#2B313B]'}"
>
  <!-- Cover Media Slot (4:3) -->
  <div
    role="button"
    tabindex="0"
    onclick={() => onOpenDetail(model)}
    onkeydown={(e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onOpenDetail(model);
      }
    }}
    class="relative aspect-[4/3] w-full bg-[#111317] overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#00AE42]"
  >
    {#if currentImageUrl && !imgFailed}
      <img
        src={currentImageUrl}
        alt={model.title}
        loading="lazy"
        referrerpolicy="no-referrer"
        onerror={() => (imgFailed = true)}
        class="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      />
    {:else}
      <div class="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#0F1216] to-black text-[#7C8594] p-4 text-center">
        <Icon name="cube" size={32} class="text-[#2B313B]" />
        <span class="text-xs line-clamp-2 max-w-[180px]">{model.title}</span>
      </div>
    {/if}

    <!-- Measured bottom contrast scrim -->
    <div
      class="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/90 via-black/45 to-transparent"
    ></div>

    <!-- Top-right Favorite Affordance -->
    <button
      type="button"
      onclick={handleFavClick}
      aria-label={isFavorite ? 'Favorilerden çıkar' : 'Favorilere ekle'}
      class="absolute top-2.5 right-2.5 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-black/75 border border-white/10 transition-colors cursor-pointer {isFavorite
        ? 'text-[#00AE42] border-[#00AE42]/50'
        : 'text-[#B4BCC8] hover:text-white'}"
    >
      <Icon name="heart" size={16} filled={isFavorite} />
    </button>

    <!-- Gallery quick prev/next on multi-image models -->
    {#if galleryImages.length > 1}
      <button
        type="button"
        onclick={(e) => cycleImage(-1, e)}
        aria-label="Önceki fotoğraf"
        class="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity absolute left-2 top-1/2 -translate-y-1/2 h-8 w-8 rounded-lg bg-black/75 border border-white/10 text-white flex items-center justify-center cursor-pointer"
      >
        <Icon name="chevron-left" size={16} />
      </button>
      <button
        type="button"
        onclick={(e) => cycleImage(1, e)}
        aria-label="Sonraki fotoğraf"
        class="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 rounded-lg bg-black/75 border border-white/10 text-white flex items-center justify-center cursor-pointer"
      >
        <Icon name="chevron-right" size={16} />
      </button>
    {/if}

    <!-- Bottom scrim metadata (clean unboxed text) -->
    <div class="absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-2 text-xs text-white/90">
      <div class="flex items-center gap-1.5 font-mono tabular-nums">
        <span>{formatDuration(model.printSeconds)}</span>
        {#if model.plateCount > 1}
          <span class="text-white/50" aria-hidden="true">·</span>
          <span>{model.plateCount} plaka</span>
        {/if}
      </div>
      {#if galleryImages.length > 1}
        <span class="font-mono text-[11px] tabular-nums text-white/75">
          {activeImgIdx + 1}/{galleryImages.length}
        </span>
      {/if}
    </div>
  </div>

  <!-- Card Body -->
  <div class="flex-1 flex flex-col p-4 gap-3">
    <!-- Title & Quiet Unboxed Metadata -->
    <div>
      <button
        type="button"
        onclick={() => onOpenDetail(model)}
        class="text-left w-full font-display text-[15px] font-semibold text-white hover:text-[#00AE42] transition-colors line-clamp-1 cursor-pointer"
        title={model.title}
      >
        {model.title}
      </button>
      <div class="mt-1 flex items-center gap-1.5 text-xs text-[#7C8594] truncate">
        <span class="truncate max-w-[115px] text-[#B4BCC8]">{model.creator.name}</span>
        <span aria-hidden="true">·</span>
        <span class="font-mono tabular-nums">{formatCompactNumber(model.downloadCount)} indirme</span>
        <span aria-hidden="true">·</span>
        <span class="font-mono tabular-nums">{formatCompactNumber(model.likeCount)} beğeni</span>
      </div>
    </div>

    <!-- Filament Weight & Live Cost Readout -->
    <div class="pt-3 border-t border-[#1E2229] flex items-end justify-between gap-3">
      <!-- Left: Gramaj + Filament Swatches -->
      <div class="min-w-0">
        <div class="flex items-center gap-2">
          <span class="font-mono text-lg font-bold tabular-nums text-white leading-none">
            {formatGrams(model.weightG)}
          </span>
          {#if model.colors.length > 0}
            <div class="flex items-center -space-x-1" title={model.materials.join(', ')}>
              {#each model.colors.slice(0, 4) as hex, i (`${hex}-${i}`)}
                <span
                  class="inline-block h-3 w-3 rounded-full border border-black ring-1 ring-white/20"
                  style="background-color: {hex}"
                ></span>
              {/each}
              {#if model.colors.length > 4}
                <span class="pl-1.5 font-mono text-[10px] text-[#7C8594]">
                  +{model.colors.length - 4}
                </span>
              {/if}
            </div>
          {/if}
        </div>
        <div class="mt-1 text-xs text-[#7C8594] truncate">
          <span>{model.materials.slice(0, 2).join(' / ')}</span>
          {#if model.profiles.length > 1}
            <span aria-hidden="true"> · </span>
            <span>{model.profiles.length} profil</span>
          {/if}
        </div>
      </div>

      <!-- Right: Production & Sale Cost -->
      <div class="text-right shrink-0">
        {#if model.weightG > 0}
          <div class="font-mono text-lg font-bold tabular-nums text-[#00AE42] leading-none">
            {formatMoney(liveCost.productionCostDisplay, config.currency)}
          </div>
          <div class="mt-1 text-xs text-[#8C95A6] font-mono tabular-nums">
            Satış {formatMoney(liveCost.salePriceDisplay, config.currency)}
          </div>
        {:else}
          <div class="font-mono text-sm text-[#7C8594]">Profil yok</div>
          <div class="mt-1 text-[11px] text-[#7C8594]">Ham STL / 3MF</div>
        {/if}
      </div>
    </div>

    <!-- Bottom Action Strip -->
    <div class="mt-auto pt-2 flex items-center gap-2">
      <button
        type="button"
        onclick={() => onOpenDetail(model)}
        class="flex-1 min-h-[40px] px-3 py-1.5 rounded-lg border border-[#1E2229] bg-black hover:border-[#2B313B] hover:text-white text-xs font-medium text-[#B4BCC8] transition-colors whitespace-nowrap cursor-pointer"
      >
        İncele
      </button>
      <button
        type="button"
        onclick={handleBasketClick}
        aria-pressed={isInBasket}
        title={isInBasket ? 'Sepetten çıkarmak için tıklayın' : 'Baskı sepetine ekle'}
        class="min-h-[40px] px-3 py-1.5 rounded-lg border text-xs transition-colors whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer {isInBasket
          ? 'border-[#00AE42] bg-[#00AE42] hover:bg-[#00C24A] text-black font-semibold'
          : 'border-[#1E2229] bg-[#111317] hover:border-[#00AE42]/60 text-[#F3F5F7] font-medium'}"
      >
        <Icon name={isInBasket ? 'check' : 'plus'} size={14} />
        <span>{isInBasket ? 'Sepette' : 'Sepete'}</span>
      </button>
    </div>
  </div>
</article>
