<script lang="ts">
  import { api, getImageSrc } from '../lib/api.ts';
  import {
    calculatePrintCost,
    formatCompactNumber,
    formatDuration,
    formatGrams,
    formatMoney,
  } from '../lib/costEngine.ts';
  import type {
    CostConfig,
    FilamentProfile,
    MakerModel,
    ModelPrintProfile,
  } from '../lib/types.ts';
  import Icon from './Icon.svelte';

  interface Props {
    model: MakerModel | null;
    config: CostConfig;
    profiles: FilamentProfile[];
    isFavorite: boolean;
    isInBasket: boolean;
    onClose: () => void;
    onToggleFavorite: (model: MakerModel, profile?: ModelPrintProfile) => void;
    onAddToBasket: (model: MakerModel, profile: ModelPrintProfile | null, quantity: number) => void;
    onRemoveFromBasket: (modelId: number) => void;
  }

  let {
    model,
    config,
    profiles,
    isFavorite,
    isInBasket,
    onClose,
    onToggleFavorite,
    onAddToBasket,
    onRemoveFromBasket,
  }: Props = $props();

  let fullModel = $state<MakerModel | null>(null);
  let loadingDetail = $state(false);
  let selectedProfileId = $state<number | null>(null);
  let activeImageIdx = $state(0);
  let quantity = $state(1);
  let imgFailed = $state(false);

  $effect(() => {
    if (!model) {
      fullModel = null;
      return;
    }
    fullModel = model;
    selectedProfileId = model.defaultProfileId ?? model.profiles[0]?.id ?? null;
    activeImageIdx = 0;
    quantity = 1;
    imgFailed = false;

    if (!model.hydrated || model.profiles.length === 0) {
      loadingDetail = true;
      api
        .getModelDetail(model.id)
        .then((res) => {
          fullModel = res;
          selectedProfileId = res.defaultProfileId ?? res.profiles[0]?.id ?? null;
        })
        .catch(() => {
          // keep summary model
        })
        .finally(() => {
          loadingDetail = false;
        });
    }
  });

  const activeModel = $derived(fullModel ?? model);

  const selectedProfile = $derived<ModelPrintProfile | null>(
    activeModel
      ? (activeModel.profiles.find((p) => p.id === selectedProfileId) ??
          activeModel.profiles[0] ??
          null)
      : null
  );

  const gallery = $derived.by(() => {
    if (!activeModel) return [];
    const urls = new Set<string>(activeModel.gallery ?? []);
    if (selectedProfile?.cover) urls.add(selectedProfile.cover);
    for (const plate of selectedProfile?.plates ?? []) {
      if (plate.thumbnail) urls.add(plate.thumbnail);
    }
    return Array.from(urls).filter(Boolean);
  });

  const activeWeightG = $derived(selectedProfile?.weightG ?? activeModel?.weightG ?? 0);
  const activeSeconds = $derived(selectedProfile?.printSeconds ?? activeModel?.printSeconds ?? 0);
  const activeFilaments = $derived(selectedProfile?.filaments ?? activeModel?.filaments ?? []);

  const cost = $derived(
    calculatePrintCost({
      weightG: activeWeightG,
      printSeconds: activeSeconds,
      filaments: activeFilaments,
      config,
      profiles,
      quantity,
    })
  );

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && model) {
      onClose();
    }
  }

  type SummarySegment = { type: 'text'; value: string } | { type: 'link'; value: string; href: string };

  function tokenizeLinks(text: string): SummarySegment[] {
    const segments: SummarySegment[] = [];
    const urlRegex = /https?:\/\/[^\s<>"'`]+/gi;
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = urlRegex.exec(text)) !== null) {
      const start = match.index;
      let rawUrl = match[0];

      // Strip trailing sentence punctuation that is not part of the URL
      let trailing = '';
      while (rawUrl.length > 0 && /[.,;:!?)]$/.test(rawUrl)) {
        const lastChar = rawUrl[rawUrl.length - 1];
        if (lastChar === ')' && (rawUrl.match(/\(/g)?.length ?? 0) >= (rawUrl.match(/\)/g)?.length ?? 0)) {
          break;
        }
        trailing = lastChar + trailing;
        rawUrl = rawUrl.slice(0, -1);
      }

      if (start > lastIndex) {
        segments.push({ type: 'text', value: text.slice(lastIndex, start) });
      }

      let safeHref = '';
      try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          safeHref = parsed.toString();
        }
      } catch {
        safeHref = '';
      }

      if (safeHref) {
        segments.push({ type: 'link', value: rawUrl, href: safeHref });
      } else {
        segments.push({ type: 'text', value: rawUrl });
      }

      if (trailing) {
        segments.push({ type: 'text', value: trailing });
      }
      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < text.length) {
      segments.push({ type: 'text', value: text.slice(lastIndex) });
    }
    return segments;
  }

  const summarySegments = $derived(
    activeModel?.summary ? tokenizeLinks(activeModel.summary) : []
  );

  function handleBasketAction() {
    if (!activeModel) return;
    if (isInBasket) {
      onRemoveFromBasket(activeModel.id);
    } else {
      onAddToBasket(activeModel, selectedProfile, quantity);
    }
  }
</script>

<svelte:window onkeydown={handleKeydown} />

{#if activeModel}
  <div
    class="fixed inset-0 z-50 flex justify-end bg-black/80 backdrop-blur-sm"
    role="dialog"
    aria-modal="true"
    aria-label={activeModel.title}
  >
    <!-- Backdrop click-to-close -->
    <button
      type="button"
      onclick={onClose}
      aria-label="Detayı kapat"
      class="hidden md:block flex-1 cursor-default"
    ></button>

    <!-- Slide-over Drawer (Full-screen on Mobile, 680px on Desktop/Tablet) -->
    <div
      class="w-full md:w-[680px] max-w-full h-full bg-[#0A0B0D] md:border-l border-[#1E2229] flex flex-col overflow-hidden"
    >
      <!-- Drawer Header -->
      <div class="h-14 shrink-0 px-4 md:px-6 border-b border-[#1E2229] bg-black flex items-center justify-between gap-3">
        <div class="min-w-0">
          <h2 class="font-display text-base font-semibold text-white truncate">
            {activeModel.title}
          </h2>
          <p class="text-xs text-[#7C8594] truncate">
            {activeModel.creator.name} · {formatCompactNumber(activeModel.downloadCount)} indirme · {formatCompactNumber(activeModel.printCount)} baskı
          </p>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onclick={() => onToggleFavorite(activeModel, selectedProfile ?? undefined)}
            aria-label={isFavorite ? 'Favorilerden çıkar' : 'Favorilere ekle'}
            class="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[#1E2229] transition-colors cursor-pointer {isFavorite
              ? 'text-[#00AE42] border-[#00AE42]/60 bg-[#00AE42]/10'
              : 'text-[#B4BCC8] hover:text-white bg-[#0A0B0D]'}"
          >
            <Icon name="heart" size={18} filled={isFavorite} />
          </button>

          <a
            href={activeModel.url}
            target="_blank"
            rel="noopener noreferrer"
            class="min-h-[40px] px-3 rounded-lg border border-[#1E2229] bg-[#0A0B0D] text-xs font-medium text-[#B4BCC8] hover:text-white hover:border-[#2B313B] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <span>MakerWorld</span>
            <Icon name="external-link" size={14} />
          </a>

          <button
            type="button"
            onclick={onClose}
            aria-label="Kapat"
            class="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[#1E2229] bg-[#0A0B0D] text-[#B4BCC8] hover:text-white cursor-pointer"
          >
            <Icon name="x" size={18} />
          </button>
        </div>
      </div>

      <!-- Scrollable Drawer Content -->
      <div class="flex-1 overflow-y-auto px-4 md:px-6 py-5 space-y-6">
        <!-- Photo Gallery -->
        <section class="space-y-2.5">
          <div class="relative aspect-[16/10] w-full rounded-xl overflow-hidden bg-black border border-[#1E2229]">
            {#if gallery[activeImageIdx] && !imgFailed}
              <img
                src={getImageSrc(gallery[activeImageIdx])}
                alt={activeModel.title}
                referrerpolicy="no-referrer"
                onerror={() => (imgFailed = true)}
                class="w-full h-full object-contain bg-black"
              />
            {:else}
              <div class="w-full h-full flex flex-col items-center justify-center gap-2 text-[#7C8594]">
                <Icon name="cube" size={36} />
                <span class="text-xs">Önizleme görseli yüklenemedi</span>
              </div>
            {/if}

            {#if gallery.length > 1}
              <button
                type="button"
                onclick={() => {
                  imgFailed = false;
                  activeImageIdx = (activeImageIdx - 1 + gallery.length) % gallery.length;
                }}
                aria-label="Önceki görsel"
                class="absolute left-3 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] rounded-lg bg-black/80 border border-white/15 text-white flex items-center justify-center cursor-pointer"
              >
                <Icon name="chevron-left" size={20} />
              </button>
              <button
                type="button"
                onclick={() => {
                  imgFailed = false;
                  activeImageIdx = (activeImageIdx + 1) % gallery.length;
                }}
                aria-label="Sonraki görsel"
                class="absolute right-3 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] rounded-lg bg-black/80 border border-white/15 text-white flex items-center justify-center cursor-pointer"
              >
                <Icon name="chevron-right" size={20} />
              </button>
            {/if}
          </div>

          {#if gallery.length > 1}
            <div class="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {#each gallery as url, idx (url)}
                <button
                  type="button"
                  onclick={() => {
                    imgFailed = false;
                    activeImageIdx = idx;
                  }}
                  class="h-14 w-20 shrink-0 rounded-lg overflow-hidden border transition-colors cursor-pointer {activeImageIdx === idx
                    ? 'border-[#00AE42]'
                    : 'border-[#1E2229] opacity-65 hover:opacity-100'}"
                >
                  <img
                    src={getImageSrc(url)}
                    alt={`Görsel ${idx + 1}`}
                    referrerpolicy="no-referrer"
                    class="w-full h-full object-cover"
                  />
                </button>
              {/each}
            </div>
          {/if}
        </section>

        <!-- Print Profile Selector -->
        {#if activeModel.profiles.length > 0}
          <section class="space-y-2.5">
            <div class="flex items-center justify-between">
              <h3 class="text-xs font-semibold text-[#B4BCC8]">
                Baskı Profilleri ({activeModel.profiles.length})
              </h3>
              {#if loadingDetail}
                <span class="text-xs text-[#7C8594]">Detaylar güncelleniyor...</span>
              {/if}
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {#each activeModel.profiles as prof (prof.id)}
                <button
                  type="button"
                  onclick={() => (selectedProfileId = prof.id)}
                  class="p-3 rounded-lg border text-left transition-colors cursor-pointer {selectedProfile?.id === prof.id
                    ? 'border-[#00AE42] bg-[#00AE42]/10'
                    : 'border-[#1E2229] bg-black hover:border-[#2B313B]'}"
                >
                  <div class="text-xs font-semibold text-white line-clamp-1">{prof.title}</div>
                  <div class="mt-1 flex items-center gap-2 font-mono text-xs tabular-nums text-[#8C95A6]">
                    <span class="text-white">{formatGrams(prof.weightG)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDuration(prof.printSeconds)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{prof.nozzleDiameter}mm</span>
                  </div>
                  <div class="mt-0.5 text-[11px] text-[#7C8594] truncate">
                    {prof.printerModel} · {prof.plates.length || 1} plaka
                  </div>
                </button>
              {/each}
            </div>
          </section>
        {/if}

        <!-- Cost Summary & Quantity Multiplier -->
        <section class="rounded-xl border border-[#1E2229] bg-black p-4 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 class="font-display text-sm font-semibold text-white">Tam Maliyet Dökümü</h3>
              <p class="text-xs text-[#7C8594] mt-0.5">
                {formatGrams(cost.baseWeightG)} net + {formatGrams(cost.wasteGrams)} fire (%{config.wastePercent}) · {formatDuration(activeSeconds * quantity)}
              </p>
            </div>

            <!-- Quantity stepper -->
            <div class="flex items-center gap-1 rounded-lg border border-[#1E2229] bg-[#0A0B0D] p-1">
              <button
                type="button"
                onclick={() => (quantity = Math.max(1, quantity - 1))}
                aria-label="Adet azalt"
                class="min-h-[36px] min-w-[36px] flex items-center justify-center rounded text-[#B4BCC8] hover:text-white cursor-pointer"
              >
                <Icon name="minus" size={14} />
              </button>
              <span class="w-10 text-center font-mono text-sm tabular-nums font-semibold text-white">
                {quantity}x
              </span>
              <button
                type="button"
                onclick={() => (quantity = Math.min(999, quantity + 1))}
                aria-label="Adet artır"
                class="min-h-[36px] min-w-[36px] flex items-center justify-center rounded text-[#B4BCC8] hover:text-white cursor-pointer"
              >
                <Icon name="plus" size={14} />
              </button>
            </div>
          </div>

          <!-- Primary KPI Strip -->
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t border-[#1E2229]">
            <div>
              <span class="block text-xs text-[#7C8594]">Toplam Filament</span>
              <span class="mt-1 block font-mono text-lg font-bold tabular-nums text-white">
                {formatGrams(cost.effectiveWeightG)}
              </span>
            </div>
            <div>
              <span class="block text-xs text-[#7C8594]">Üretim Maliyeti</span>
              <span class="mt-1 block font-mono text-lg font-bold tabular-nums text-white">
                {formatMoney(cost.productionCostDisplay, config.currency)}
              </span>
            </div>
            <div class="col-span-2 sm:col-span-1">
              <span class="block text-xs text-[#7C8594]">Önerilen Satış (+%{config.profitMarginPercent})</span>
              <span class="mt-1 block font-mono text-lg font-bold tabular-nums text-[#00AE42]">
                {formatMoney(cost.salePriceDisplay, config.currency)}
              </span>
            </div>
          </div>

          <!-- Detailed Cost Rows -->
          <div class="space-y-2 pt-3 border-t border-[#1E2229] text-xs">
            <div class="flex items-center justify-between text-[#B4BCC8]">
              <span>Filament ({formatGrams(cost.baseWeightG)} × {cost.effectivePricePerGramTry.toFixed(2)} ₺/g)</span>
              <span class="font-mono tabular-nums text-white">
                {formatMoney(cost.filamentCostDisplay, config.currency)}
              </span>
            </div>
            <div class="flex items-center justify-between text-[#B4BCC8]">
              <span>Fire / Destek / Purge (%{config.wastePercent} · {formatGrams(cost.wasteGrams)})</span>
              <span class="font-mono tabular-nums text-white">
                {formatMoney(cost.wasteCostDisplay, config.currency)}
              </span>
            </div>
            <div class="flex items-center justify-between text-[#B4BCC8]">
              <span>Elektrik ({config.printerPowerWatts} W × {cost.printHours.toFixed(2)} sa × {config.electricityPriceKwh} ₺/kWh)</span>
              <span class="font-mono tabular-nums text-white">
                {formatMoney(cost.electricityCostDisplay, config.currency)}
              </span>
            </div>
            <div class="flex items-center justify-between text-[#B4BCC8]">
              <span>Yazıcı Yıpranma ({cost.printHours.toFixed(2)} sa × {config.hourlyWearTry} ₺/sa)</span>
              <span class="font-mono tabular-nums text-white">
                {formatMoney(cost.wearCostDisplay, config.currency)}
              </span>
            </div>
            <div class="flex items-center justify-between pt-2 border-t border-[#1E2229] text-[#00AE42] font-medium">
              <span>Net Kâr Marjı (+%{config.profitMarginPercent})</span>
              <span class="font-mono tabular-nums font-semibold">
                +{formatMoney(cost.profitDisplay, config.currency)}
              </span>
            </div>
          </div>

          <!-- Per-Filament Material & Color Breakdown -->
          {#if cost.filamentLines.length > 0}
            <div class="pt-3 border-t border-[#1E2229] space-y-2">
              <span class="block text-xs font-semibold text-[#B4BCC8]">Filament Renk ve Malzeme Kırılımı</span>
              <div class="space-y-1.5">
                {#each cost.filamentLines as line, idx (`${line.material}-${line.color}-${idx}`)}
                  <div class="flex items-center justify-between gap-2 text-xs py-1">
                    <div class="flex items-center gap-2 min-w-0">
                      <span
                        class="h-3.5 w-3.5 shrink-0 rounded-full border border-white/25"
                        style="background-color: {line.color}"
                      ></span>
                      <span class="text-white font-medium truncate">{line.material}</span>
                      <span class="text-[#7C8594] truncate">({line.matchedProfileName})</span>
                    </div>
                    <div class="flex items-center gap-3 font-mono tabular-nums shrink-0">
                      <span class="text-[#B4BCC8]">{formatGrams(line.grams)}</span>
                      <span class="text-white">{formatMoney(line.costTry, 'TRY')}</span>
                    </div>
                  </div>
                {/each}
              </div>
            </div>
          {/if}
        </section>

        <!-- Plate Breakdown Table -->
        {#if selectedProfile && selectedProfile.plates.length > 0}
          <section class="space-y-2.5">
            <h3 class="text-xs font-semibold text-[#B4BCC8]">
              Plaka Bazlı Döküm ({selectedProfile.plates.length} Plaka)
            </h3>
            <div class="overflow-x-auto rounded-lg border border-[#1E2229]">
              <table class="w-full text-left text-xs">
                <thead class="bg-black text-[#7C8594] border-b border-[#1E2229]">
                  <tr>
                    <th class="py-2.5 px-3 font-medium">Plaka</th>
                    <th class="py-2.5 px-3 font-medium text-right">Gramaj</th>
                    <th class="py-2.5 px-3 font-medium text-right">Süre</th>
                    <th class="py-2.5 px-3 font-medium text-right">Tahmini Maliyet</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[#1E2229] bg-[#0A0B0D]">
                  {#each selectedProfile.plates as plate (plate.index)}
                    {@const plateCost = calculatePrintCost({
                      weightG: plate.weightG,
                      printSeconds: plate.printSeconds,
                      filaments: plate.filaments,
                      config,
                      profiles,
                      quantity,
                    })}
                    <tr class="hover:bg-[#111317]">
                      <td class="py-2 px-3 flex items-center gap-2.5">
                        {#if plate.thumbnail}
                          <img
                            src={getImageSrc(plate.thumbnail)}
                            alt={plate.name}
                            referrerpolicy="no-referrer"
                            class="h-8 w-8 rounded object-cover border border-[#1E2229] bg-black shrink-0"
                          />
                        {/if}
                        <span class="text-white truncate max-w-[180px]">
                          #{plate.index} {plate.name}
                        </span>
                      </td>
                      <td class="py-2 px-3 text-right font-mono tabular-nums text-[#B4BCC8]">
                        {formatGrams(plate.weightG * quantity)}
                      </td>
                      <td class="py-2 px-3 text-right font-mono tabular-nums text-[#B4BCC8]">
                        {formatDuration(plate.printSeconds * quantity)}
                      </td>
                      <td class="py-2 px-3 text-right font-mono tabular-nums text-[#00AE42] font-medium">
                        {formatMoney(plateCost.productionCostDisplay, config.currency)}
                      </td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          </section>
        {/if}

        <!-- Description & Metadata -->
        {#if activeModel.summary || activeModel.tags.length > 0}
          <section class="space-y-2.5 pb-2">
            {#if activeModel.summary}
              <h3 class="text-xs font-semibold text-[#B4BCC8]">Açıklama</h3>
              <div class="rounded-xl border border-[#1E2229] bg-black/60 p-4 text-[13px] leading-relaxed text-[#B4BCC8] whitespace-pre-line break-words">
                {#each summarySegments as seg, idx (`${idx}-${seg.type}`)}
                  {#if seg.type === 'link'}
                    <a
                      href={seg.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="text-[#00AE42] hover:text-[#00C24A] underline underline-offset-2 decoration-[#00AE42]/50 hover:decoration-[#00C24A] break-all transition-colors"
                    >{seg.value}</a>
                  {:else}
                    {seg.value}
                  {/if}
                {/each}
              </div>
            {/if}
            {#if activeModel.tags.length > 0}
              <div class="text-xs text-[#7C8594] pt-1">
                Etiketler: {activeModel.tags.join(' · ')} · Lisans: {activeModel.license}
              </div>
            {/if}
          </section>
        {/if}
      </div>

      <!-- Sticky Drawer Action Footer -->
      <div class="shrink-0 px-4 md:px-6 py-3.5 border-t border-[#1E2229] bg-black flex items-center justify-between gap-3">
        <div>
          <span class="block text-[11px] text-[#7C8594]">{quantity} adet üretim / satış</span>
          <div class="font-mono text-sm tabular-nums">
            <span class="text-white font-semibold">
              {formatMoney(cost.productionCostDisplay, config.currency)}
            </span>
            <span class="text-[#7C8594] mx-1">/</span>
            <span class="text-[#00AE42] font-bold">
              {formatMoney(cost.salePriceDisplay, config.currency)}
            </span>
          </div>
        </div>

        <button
          type="button"
          onclick={handleBasketAction}
          aria-pressed={isInBasket}
          title={isInBasket ? 'Sepetten çıkarmak için tıklayın' : 'Baskı sepetine ekle'}
          class="min-h-[44px] px-5 py-2 rounded-lg text-sm font-semibold transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer {isInBasket
            ? 'border border-[#00AE42] bg-[#00AE42]/15 hover:bg-red-500/15 hover:border-red-500/50 hover:text-red-300 text-[#00AE42]'
            : 'bg-[#00AE42] hover:bg-[#00C24A] text-black'}"
        >
          <Icon name={isInBasket ? 'check' : 'shopping-bag'} size={16} />
          <span>{isInBasket ? 'Sepette · Çıkar' : 'Baskı Sepetine Ekle'}</span>
        </button>
      </div>
    </div>
  </div>
{/if}
