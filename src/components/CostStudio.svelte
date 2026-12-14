<script lang="ts">
  import { calculatePrintCost, formatMoney } from '../lib/costEngine.ts';
  import type { CostConfig, CurrencyCode, FilamentProfile } from '../lib/types.ts';
  import Icon from './Icon.svelte';

  interface Props {
    config: CostConfig;
    profiles: FilamentProfile[];
    workerUrl: string;
    proxySecret: string;
    onConfigChange: (patch: Partial<CostConfig>) => void;
    onProfilePriceChange: (profileId: number, pricePerKgTry: number) => void;
    onOpenProfilesTab: () => void;
    onOpenWorkerSetup: () => void;
    onExportSettings: () => void;
    onImportSettings: (file: File) => Promise<string>;
    mobileClose?: () => void;
  }

  let {
    config,
    profiles,
    workerUrl,
    proxySecret,
    onConfigChange,
    onProfilePriceChange,
    onOpenProfilesTab,
    onOpenWorkerSetup,
    onExportSettings,
    onImportSettings,
    mobileClose,
  }: Props = $props();

  let fileInputEl = $state<HTMLInputElement | null>(null);
  let transferMsg = $state('');
  let transferIsError = $state(false);
  let importing = $state(false);

  async function handleFilePicked(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    importing = true;
    transferMsg = '';
    transferIsError = false;
    try {
      transferMsg = await onImportSettings(file);
    } catch (err) {
      transferIsError = true;
      transferMsg = err instanceof Error ? err.message : 'Yedek dosyası okunamadı.';
    } finally {
      importing = false;
      setTimeout(() => (transferMsg = ''), 4500);
    }
  }

  function triggerExport() {
    onExportSettings();
    transferIsError = false;
    transferMsg = 'Ayarlar JSON olarak indirildi.';
    setTimeout(() => (transferMsg = ''), 3500);
  }

  const isRemoteWorker = $derived(Boolean(workerUrl && workerUrl !== 'local'));

  const workerDisplayLabel = $derived.by(() => {
    if (!workerUrl) return 'Bağlı değil';
    if (workerUrl === 'local') return 'Yerel Sunucu';
    try {
      return new URL(workerUrl).hostname;
    } catch {
      return workerUrl;
    }
  });

  const activeProfile = $derived(
    profiles.find((p) => p.id === config.activeProfileId) ?? profiles[0]
  );

  const pricePerGramTry = $derived(
    activeProfile && activeProfile.spoolWeightG > 0
      ? Number((activeProfile.pricePerKgTry / activeProfile.spoolWeightG).toFixed(4))
      : 0.65
  );

  // Live 100g / 2h sample preview so the user sees immediate effect of every parameter
  const sampleCost = $derived(
    calculatePrintCost({
      weightG: 100,
      printSeconds: 7200,
      config,
      profiles,
    })
  );

  const printerPresets = [
    { label: 'A1 mini', watts: 75 },
    { label: 'A1 / P1S', watts: 120 },
    { label: 'X1C / H2D', watts: 155 },
  ];

  function handleKgInput(e: Event) {
    const val = Number((e.currentTarget as HTMLInputElement).value);
    if (!activeProfile || !Number.isFinite(val) || val < 0) return;
    onProfilePriceChange(activeProfile.id, val);
  }

  function handleGramInput(e: Event) {
    const val = Number((e.currentTarget as HTMLInputElement).value);
    if (!activeProfile || !Number.isFinite(val) || val < 0) return;
    const spool = activeProfile.spoolWeightG > 0 ? activeProfile.spoolWeightG : 1000;
    onProfilePriceChange(activeProfile.id, Number((val * spool).toFixed(2)));
  }

  function handleNumericConfig(field: keyof CostConfig, e: Event) {
    const val = Number((e.currentTarget as HTMLInputElement).value);
    if (!Number.isFinite(val) || val < 0) return;
    onConfigChange({ [field]: val } as Partial<CostConfig>);
  }

  function setCurrency(currency: CurrencyCode) {
    onConfigChange({ currency });
  }
</script>

<div class="flex flex-col h-full bg-[#0A0B0D] text-[#F3F5F7]">
  <!-- Header -->
  <div class="px-5 py-4 border-b border-[#1E2229] flex items-center justify-between gap-2">
    <div>
      <h2 class="font-display text-base font-semibold text-white">Maliyet Stüdyosu</h2>
      <p class="text-xs text-[#7C8594] mt-0.5">Ayarlar tarayıcıda otomatik kaydedilir</p>
    </div>
    {#if mobileClose}
      <button
        type="button"
        onclick={mobileClose}
        class="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-[#1E2229] text-[#B4BCC8] hover:text-white cursor-pointer"
        aria-label="Maliyet panelini kapat"
      >
        <Icon name="x" size={18} />
      </button>
    {/if}
  </div>

  <!-- Scrollable controls -->
  <div class="flex-1 overflow-y-auto px-5 py-5 space-y-6">
    <!-- Section 1: Active Filament & Bi-directional Price -->
    <section class="space-y-3">
      <div class="flex items-center justify-between">
        <span class="text-xs font-semibold text-[#B4BCC8]">Filament Fiyatlandırma</span>
        <button
          type="button"
          onclick={onOpenProfilesTab}
          class="text-xs text-[#00AE42] hover:text-[#00C24A] font-medium cursor-pointer"
        >
          Makaraları yönet
        </button>
      </div>

      <div>
        <label for="studio-profile" class="block text-xs text-[#7C8594] mb-1.5">
          Aktif Makara Profili
        </label>
        <select
          id="studio-profile"
          value={config.activeProfileId}
          onchange={(e) =>
            onConfigChange({ activeProfileId: Number((e.currentTarget as HTMLSelectElement).value) })}
          class="w-full min-h-[44px] xl:min-h-[38px] px-3 rounded-lg bg-black border border-[#1E2229] text-sm text-white focus:outline-none focus:border-[#00AE42]"
        >
          {#each profiles as prof (prof.id)}
            <option value={prof.id}>
              {prof.name} ({prof.material}) — {prof.pricePerKgTry} ₺/kg
            </option>
          {/each}
        </select>
      </div>

      <!-- Bi-directional TL/kg and TL/g inputs -->
      <div class="grid grid-cols-2 gap-2.5">
        <div>
          <label for="studio-kg" class="block text-xs text-[#7C8594] mb-1.5">
            Fiyat (₺ / kg)
          </label>
          <input
            id="studio-kg"
            type="number"
            inputmode="decimal"
            min="0"
            step="10"
            value={activeProfile?.pricePerKgTry ?? 650}
            oninput={handleKgInput}
            class="w-full min-h-[44px] xl:min-h-[38px] px-3 rounded-lg bg-black border border-[#1E2229] font-mono text-sm tabular-nums text-white focus:outline-none focus:border-[#00AE42]"
          />
        </div>
        <div>
          <label for="studio-gram" class="block text-xs text-[#7C8594] mb-1.5">
            Fiyat (₺ / gram)
          </label>
          <input
            id="studio-gram"
            type="number"
            inputmode="decimal"
            min="0"
            step="0.01"
            value={pricePerGramTry}
            oninput={handleGramInput}
            class="w-full min-h-[44px] xl:min-h-[38px] px-3 rounded-lg bg-black border border-[#1E2229] font-mono text-sm tabular-nums text-white focus:outline-none focus:border-[#00AE42]"
          />
        </div>
      </div>

      <!-- Material Auto-match toggle -->
      <div class="space-y-1.5 pt-1">
        <label class="flex items-start gap-2.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={config.autoMatchMaterial}
            onchange={(e) =>
              onConfigChange({ autoMatchMaterial: (e.currentTarget as HTMLInputElement).checked })}
            class="mt-0.5 h-4 w-4 rounded accent-[#00AE42] cursor-pointer"
          />
          <span class="text-xs leading-relaxed text-[#B4BCC8]">
            Malzemeyi otomatik eşleştir (PLA, PETG, TPU, ABS)
          </span>
        </label>
        <p class="pl-6.5 text-[11px] leading-relaxed {config.autoMatchMaterial ? 'text-[#7C8594]' : 'text-[#00AE42]'}">
          {#if config.autoMatchMaterial}
            Açık: Modeldeki her malzeme kendi kayıtlı profil fiyatıyla hesaplanır; eşleşmeyenler aktif makarayı kullanır.
          {:else}
            Kapalı: Modeldeki malzeme türü yok sayılır; tüm modeller yalnızca yukarıdaki <strong class="font-medium text-white">{activeProfile?.name ?? 'Aktif Makara'}</strong> ({activeProfile?.pricePerKgTry ?? 650} ₺/kg) fiyatıyla hesaplanır.
          {/if}
        </p>
      </div>
    </section>

    <hr class="border-[#1E2229]" />

    <!-- Section 2: Electricity & Printer Power -->
    <section class="space-y-3">
      <span class="block text-xs font-semibold text-[#B4BCC8]">Elektrik ve Yazıcı</span>

      <div class="grid grid-cols-2 gap-2.5">
        <div>
          <label for="studio-kwh" class="block text-xs text-[#7C8594] mb-1.5">
            Elektrik (₺/kWh)
          </label>
          <input
            id="studio-kwh"
            type="number"
            inputmode="decimal"
            min="0"
            step="0.1"
            value={config.electricityPriceKwh}
            oninput={(e) => handleNumericConfig('electricityPriceKwh', e)}
            class="w-full min-h-[44px] xl:min-h-[38px] px-3 rounded-lg bg-black border border-[#1E2229] font-mono text-sm tabular-nums text-white focus:outline-none focus:border-[#00AE42]"
          />
        </div>
        <div>
          <label for="studio-watts" class="block text-xs text-[#7C8594] mb-1.5">
            Ortalama Güç (W)
          </label>
          <input
            id="studio-watts"
            type="number"
            inputmode="decimal"
            min="0"
            step="5"
            value={config.printerPowerWatts}
            oninput={(e) => handleNumericConfig('printerPowerWatts', e)}
            class="w-full min-h-[44px] xl:min-h-[38px] px-3 rounded-lg bg-black border border-[#1E2229] font-mono text-sm tabular-nums text-white focus:outline-none focus:border-[#00AE42]"
          />
        </div>
      </div>

      <!-- Printer wattage quick presets -->
      <div class="grid grid-cols-3 gap-1.5">
        {#each printerPresets as preset (preset.label)}
          <button
            type="button"
            onclick={() => onConfigChange({ printerPowerWatts: preset.watts })}
            class="min-h-[36px] px-2 py-1 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer {config.printerPowerWatts === preset.watts
              ? 'border-[#00AE42] bg-[#00AE42]/15 text-[#00AE42]'
              : 'border-[#1E2229] bg-black text-[#8C95A6] hover:text-white'}"
          >
            {preset.label}
          </button>
        {/each}
      </div>
    </section>

    <hr class="border-[#1E2229]" />

    <!-- Section 3: Waste, Wear & Profit Margin -->
    <section class="space-y-3">
      <span class="block text-xs font-semibold text-[#B4BCC8]">Fire, Yıpranma ve Kâr</span>

      <div class="grid grid-cols-2 gap-2.5">
        <div>
          <label for="studio-waste" class="block text-xs text-[#7C8594] mb-1.5">
            Fire / Purge (%)
          </label>
          <input
            id="studio-waste"
            type="number"
            inputmode="decimal"
            min="0"
            max="200"
            step="1"
            value={config.wastePercent}
            oninput={(e) => handleNumericConfig('wastePercent', e)}
            class="w-full min-h-[44px] xl:min-h-[38px] px-3 rounded-lg bg-black border border-[#1E2229] font-mono text-sm tabular-nums text-white focus:outline-none focus:border-[#00AE42]"
          />
        </div>
        <div>
          <label for="studio-wear" class="block text-xs text-[#7C8594] mb-1.5">
            Yıpranma (₺/saat)
          </label>
          <input
            id="studio-wear"
            type="number"
            inputmode="decimal"
            min="0"
            step="0.5"
            value={config.hourlyWearTry}
            oninput={(e) => handleNumericConfig('hourlyWearTry', e)}
            class="w-full min-h-[44px] xl:min-h-[38px] px-3 rounded-lg bg-black border border-[#1E2229] font-mono text-sm tabular-nums text-white focus:outline-none focus:border-[#00AE42]"
          />
        </div>
      </div>

      <div>
        <div class="flex items-center justify-between mb-1.5">
          <label for="studio-profit" class="text-xs text-[#7C8594]">Satış Kâr Marjı</label>
          <span class="font-mono text-xs tabular-nums font-semibold text-[#00AE42]">
            %{config.profitMarginPercent}
          </span>
        </div>
        <div class="flex items-center gap-2.5">
          <input
            id="studio-profit"
            type="range"
            min="0"
            max="300"
            step="5"
            value={config.profitMarginPercent}
            oninput={(e) => handleNumericConfig('profitMarginPercent', e)}
            class="flex-1 accent-[#00AE42] cursor-pointer"
          />
          <input
            type="number"
            inputmode="decimal"
            min="0"
            max="2000"
            step="5"
            aria-label="Satış kâr marjı yüzdesi"
            value={config.profitMarginPercent}
            oninput={(e) => handleNumericConfig('profitMarginPercent', e)}
            class="w-20 min-h-[40px] xl:min-h-[36px] px-2.5 rounded-lg bg-black border border-[#1E2229] font-mono text-sm tabular-nums text-white text-right focus:outline-none focus:border-[#00AE42]"
          />
        </div>
      </div>
    </section>

    <hr class="border-[#1E2229]" />

    <!-- Section 4: Currency & Rates -->
    <section class="space-y-3">
      <span class="block text-xs font-semibold text-[#B4BCC8]">Para Birimi</span>

      <div class="grid grid-cols-3 gap-1 p-1 rounded-lg bg-black border border-[#1E2229]">
        {#each (['TRY', 'USD', 'EUR'] as const) as curr (curr)}
          <button
            type="button"
            onclick={() => setCurrency(curr)}
            class="min-h-[36px] rounded-md text-xs font-mono font-semibold transition-colors cursor-pointer {config.currency === curr
              ? 'bg-[#00AE42] text-black'
              : 'text-[#8C95A6] hover:text-white'}"
          >
            {curr === 'TRY' ? '₺ TRY' : curr === 'USD' ? '$ USD' : '€ EUR'}
          </button>
        {/each}
      </div>

      {#if config.currency !== 'TRY'}
        <div class="grid grid-cols-2 gap-2.5">
          <div>
            <label for="studio-usd" class="block text-xs text-[#7C8594] mb-1">1 USD (₺)</label>
            <input
              id="studio-usd"
              type="number"
              inputmode="decimal"
              min="1"
              step="0.1"
              value={config.usdRate}
              oninput={(e) => handleNumericConfig('usdRate', e)}
              class="w-full min-h-[40px] px-2.5 rounded-lg bg-black border border-[#1E2229] font-mono text-xs tabular-nums text-white focus:outline-none focus:border-[#00AE42]"
            />
          </div>
          <div>
            <label for="studio-eur" class="block text-xs text-[#7C8594] mb-1">1 EUR (₺)</label>
            <input
              id="studio-eur"
              type="number"
              inputmode="decimal"
              min="1"
              step="0.1"
              value={config.eurRate}
              oninput={(e) => handleNumericConfig('eurRate', e)}
              class="w-full min-h-[40px] px-2.5 rounded-lg bg-black border border-[#1E2229] font-mono text-xs tabular-nums text-white focus:outline-none focus:border-[#00AE42]"
            />
          </div>
        </div>
      {/if}
    </section>
  </div>

  <!-- Live 100g / 2h Reference Calibration Footer -->
  <div class="px-5 py-3.5 border-t border-[#1E2229] bg-black">
    <div class="flex items-center justify-between text-[11px] text-[#7C8594] mb-1.5">
      <span>Referans (100 g · 2 sa)</span>
      <span class="font-mono tabular-nums">{pricePerGramTry.toFixed(2)} ₺/g</span>
    </div>
    <div class="flex items-baseline justify-between gap-2">
      <div>
        <span class="block text-[11px] text-[#7C8594]">Üretim</span>
        <span class="font-mono text-sm tabular-nums font-semibold text-white">
          {formatMoney(sampleCost.productionCostDisplay, config.currency)}
        </span>
      </div>
      <div class="text-right">
        <span class="block text-[11px] text-[#7C8594]">Satış (+%{config.profitMarginPercent})</span>
        <span class="font-mono text-sm tabular-nums font-bold text-[#00AE42]">
          {formatMoney(sampleCost.salePriceDisplay, config.currency)}
        </span>
      </div>
    </div>
    <!-- Export / Import Backup Row -->
    <div class="mt-3 pt-2.5 border-t border-[#1E2229] space-y-2">
      <input
        bind:this={fileInputEl}
        type="file"
        accept=".json,application/json"
        onchange={handleFilePicked}
        class="hidden"
      />
      <div class="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onclick={triggerExport}
          class="min-h-[34px] px-2.5 rounded-md border border-[#1E2229] bg-[#0A0B0D] hover:border-[#2B313B] text-[11px] font-medium text-[#B4BCC8] hover:text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <Icon name="download" size={13} />
          <span>Dışa Aktar</span>
        </button>
        <button
          type="button"
          disabled={importing}
          onclick={() => fileInputEl?.click()}
          class="min-h-[34px] px-2.5 rounded-md border border-[#1E2229] bg-[#0A0B0D] hover:border-[#2B313B] disabled:opacity-50 text-[11px] font-medium text-[#B4BCC8] hover:text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <Icon name="upload" size={13} />
          <span>{importing ? 'Yükleniyor...' : 'İçe Aktar'}</span>
        </button>
      </div>
      {#if transferMsg}
        <p class="text-[11px] leading-snug {transferIsError ? 'text-red-300' : 'text-[#00AE42]'}">
          {transferMsg}
        </p>
      {/if}
    </div>

    <div class="mt-2.5 pt-2.5 border-t border-[#1E2229] flex items-center justify-between gap-2 text-[11px]">
      <span class="text-[#7C8594] truncate" title={workerUrl || 'Worker ayarlanmadı'}>
        Worker: <span class="font-mono text-[#B4BCC8]">{workerDisplayLabel}</span>{#if isRemoteWorker}
          <span aria-hidden="true"> · </span><span class={proxySecret ? 'text-[#00AE42]' : 'text-[#7C8594]'}>{proxySecret ? 'Şifreli' : 'Şifresiz'}</span>
        {/if}
      </span>
      <button
        type="button"
        onclick={onOpenWorkerSetup}
        class="text-[#00AE42] hover:text-[#00C24A] font-medium whitespace-nowrap shrink-0 cursor-pointer"
      >
        Worker Ayarları
      </button>
    </div>
  </div>
</div>
