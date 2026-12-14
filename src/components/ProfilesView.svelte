<script lang="ts">
  import type { CostConfig, FilamentProfile } from '../lib/types.ts';
  import Icon from './Icon.svelte';

  interface Props {
    profiles: FilamentProfile[];
    config: CostConfig;
    onCreateProfile: (input: {
      name: string;
      material: string;
      brand: string;
      colorHex: string;
      pricePerKgTry: number;
      spoolWeightG: number;
      isDefault: boolean;
    }) => Promise<void>;
    onUpdateProfile: (
      id: number,
      patch: Partial<Omit<FilamentProfile, 'id' | 'createdAt'>>
    ) => Promise<void>;
    onDeleteProfile: (id: number) => Promise<void>;
    onSetActiveProfile: (id: number) => void;
  }

  let {
    profiles,
    config,
    onCreateProfile,
    onUpdateProfile,
    onDeleteProfile,
    onSetActiveProfile,
  }: Props = $props();

  let newName = $state('');
  let newMaterial = $state('PLA');
  let newBrand = $state('');
  let newColor = $state('#00AE42');
  let newPriceKg = $state(680);
  let newSpoolG = $state(1000);
  let newIsDefault = $state(false);
  let saving = $state(false);
  let errorMsg = $state('');

  const materialOptions = [
    'PLA',
    'PLA+',
    'MATTE PLA',
    'SILK PLA',
    'PETG',
    'ABS',
    'ASA',
    'TPU',
    'PLA-CF',
    'PETG-CF',
    'PA-CF',
  ];

  async function handleSubmit(e: SubmitEvent) {
    e.preventDefault();
    errorMsg = '';
    if (!newName.trim()) {
      errorMsg = 'Lütfen profil için bir ad girin.';
      return;
    }
    saving = true;
    try {
      await onCreateProfile({
        name: newName.trim(),
        material: newMaterial,
        brand: newBrand.trim(),
        colorHex: newColor,
        pricePerKgTry: Number(newPriceKg) || 0,
        spoolWeightG: Number(newSpoolG) || 1000,
        isDefault: newIsDefault,
      });
      newName = '';
      newBrand = '';
      newIsDefault = false;
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Profil kaydedilemedi.';
    } finally {
      saving = false;
    }
  }

  async function handleInlinePriceChange(prof: FilamentProfile, valueStr: string) {
    const val = Number(valueStr);
    if (!Number.isFinite(val) || val < 0) return;
    await onUpdateProfile(prof.id, { pricePerKgTry: val });
  }

  async function handleInlineGramPriceChange(prof: FilamentProfile, valueStr: string) {
    const val = Number(valueStr);
    if (!Number.isFinite(val) || val < 0) return;
    const spool = prof.spoolWeightG > 0 ? prof.spoolWeightG : 1000;
    await onUpdateProfile(prof.id, { pricePerKgTry: Number((val * spool).toFixed(2)) });
  }
</script>

<div class="max-w-5xl mx-auto px-4 lg:px-8 py-6 space-y-8">
  <div>
    <h1 class="font-display text-2xl font-bold text-white">Filament Profilleri ve Makara Fiyatları</h1>
    <p class="text-sm text-[#8C95A6] mt-1">
      Filament profilleriniz seçili bağlantı moduna göre tarayıcınızda (localStorage) veya yerel SQLite veritabanında kalıcı olarak saklanır. Otomatik eşleştirme açıkken modelin malzemesine uygun fiyat doğrudan seçilir.
    </p>
  </div>

  <!-- Add New Filament Spool Form -->
  <form
    onsubmit={handleSubmit}
    class="rounded-xl border border-[#1E2229] bg-[#0A0B0D] p-5 space-y-4"
  >
    <h2 class="font-display text-base font-semibold text-white">Yeni Makara Profili Ekle</h2>

    {#if errorMsg}
      <div class="p-3 rounded-lg border border-red-500/40 bg-red-500/10 text-xs text-red-300">
        {errorMsg}
      </div>
    {/if}

    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
      <div>
        <label for="prof-name" class="block text-xs text-[#7C8594] mb-1.5">Profil Adı</label>
        <input
          id="prof-name"
          type="text"
          bind:value={newName}
          placeholder="Örn. Porima Mat Siyah PLA"
          required
          class="w-full min-h-[44px] px-3 rounded-lg bg-black border border-[#1E2229] text-sm text-white placeholder-[#525B6B] focus:outline-none focus:border-[#00AE42]"
        />
      </div>

      <div>
        <label for="prof-mat" class="block text-xs text-[#7C8594] mb-1.5">Malzeme Türü</label>
        <select
          id="prof-mat"
          bind:value={newMaterial}
          class="w-full min-h-[44px] px-3 rounded-lg bg-black border border-[#1E2229] text-sm text-white focus:outline-none focus:border-[#00AE42]"
        >
          {#each materialOptions as mat (mat)}
            <option value={mat}>{mat}</option>
          {/each}
        </select>
      </div>

      <div>
        <label for="prof-brand" class="block text-xs text-[#7C8594] mb-1.5">Marka (Opsiyonel)</label>
        <input
          id="prof-brand"
          type="text"
          bind:value={newBrand}
          placeholder="Bambu, eSUN, Porima..."
          class="w-full min-h-[44px] px-3 rounded-lg bg-black border border-[#1E2229] text-sm text-white placeholder-[#525B6B] focus:outline-none focus:border-[#00AE42]"
        />
      </div>

      <div>
        <label for="prof-color" class="block text-xs text-[#7C8594] mb-1.5">Makara Rengi</label>
        <div class="flex items-center gap-2">
          <input
            id="prof-color"
            type="color"
            bind:value={newColor}
            class="h-[44px] w-14 rounded-lg bg-black border border-[#1E2229] p-1 cursor-pointer"
          />
          <input
            type="text"
            bind:value={newColor}
            aria-label="Renk hex kodu"
            class="flex-1 min-h-[44px] px-3 rounded-lg bg-black border border-[#1E2229] font-mono text-xs text-white focus:outline-none focus:border-[#00AE42]"
          />
        </div>
      </div>

      <div>
        <label for="prof-price" class="block text-xs text-[#7C8594] mb-1.5">Makara Fiyatı (₺)</label>
        <input
          id="prof-price"
          type="number"
          inputmode="decimal"
          min="0"
          step="10"
          bind:value={newPriceKg}
          class="w-full min-h-[44px] px-3 rounded-lg bg-black border border-[#1E2229] font-mono text-sm tabular-nums text-white focus:outline-none focus:border-[#00AE42]"
        />
      </div>

      <div>
        <label for="prof-spool" class="block text-xs text-[#7C8594] mb-1.5">Makara Ağırlığı (gram)</label>
        <input
          id="prof-spool"
          type="number"
          inputmode="numeric"
          min="50"
          step="50"
          bind:value={newSpoolG}
          class="w-full min-h-[44px] px-3 rounded-lg bg-black border border-[#1E2229] font-mono text-sm tabular-nums text-white focus:outline-none focus:border-[#00AE42]"
        />
      </div>

      <div class="flex items-end">
        <div class="w-full min-h-[44px] px-3 rounded-lg bg-black/60 border border-[#1E2229] flex items-center justify-between">
          <span class="text-xs text-[#7C8594]">Gram Fiyatı</span>
          <span class="font-mono text-sm tabular-nums font-semibold text-[#00AE42]">
            {(newSpoolG > 0 ? newPriceKg / newSpoolG : 0).toFixed(3)} ₺/g
          </span>
        </div>
      </div>

      <div class="flex items-end">
        <button
          type="submit"
          disabled={saving}
          class="w-full min-h-[44px] px-4 py-2 rounded-lg bg-[#00AE42] hover:bg-[#00C24A] disabled:opacity-50 text-black text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <Icon name="plus" size={16} />
          <span>{saving ? 'Kaydediliyor...' : 'Profili Kaydet'}</span>
        </button>
      </div>
    </div>
  </form>

  <!-- Profiles Responsive List / Table -->
  <section class="space-y-3">
    <div class="flex items-center justify-between">
      <h2 class="font-display text-base font-semibold text-white">
        Kayıtlı Profiller ({profiles.length})
      </h2>
      <span class="text-xs text-[#7C8594]">Fiyatları doğrudan tablo üzerinden düzenleyebilirsiniz</span>
    </div>

    <div class="rounded-xl border border-[#1E2229] bg-[#0A0B0D] divide-y divide-[#1E2229]">
      {#each profiles as prof (prof.id)}
        {@const isActive = config.activeProfileId === prof.id}
        {@const perGram = prof.spoolWeightG > 0 ? prof.pricePerKgTry / prof.spoolWeightG : 0}
        <div class="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#111317]/60 transition-colors">
          <!-- Identity -->
          <div class="flex items-center gap-3 min-w-0">
            <span
              class="h-4 w-4 shrink-0 rounded-full border border-white/25"
              style="background-color: {prof.colorHex}"
            ></span>
            <div class="min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="font-medium text-sm text-white">{prof.name}</span>
                {#if isActive}
                  <span class="text-xs font-medium text-[#00AE42]">· Aktif Profil</span>
                {/if}
              </div>
              <div class="text-xs text-[#7C8594] mt-0.5">
                {prof.material}
                {#if prof.brand}
                  <span> · {prof.brand}</span>
                {/if}
                <span> · {prof.spoolWeightG} g makara</span>
              </div>
            </div>
          </div>

          <!-- Inline Editable Price + Actions -->
          <div class="flex flex-wrap items-center gap-3">
            <div class="flex items-center gap-1.5">
              <label class="text-[11px] text-[#7C8594]" for={`kg-${prof.id}`}>₺/makara</label>
              <input
                id={`kg-${prof.id}`}
                type="number"
                inputmode="decimal"
                min="0"
                step="10"
                value={prof.pricePerKgTry}
                onchange={(e) =>
                  handleInlinePriceChange(prof, (e.currentTarget as HTMLInputElement).value)}
                class="w-24 min-h-[40px] px-2.5 rounded-lg bg-black border border-[#1E2229] font-mono text-xs tabular-nums text-white text-right focus:outline-none focus:border-[#00AE42]"
              />
            </div>

            <div class="flex items-center gap-1.5">
              <label class="text-[11px] text-[#7C8594]" for={`g-${prof.id}`}>₺/gram</label>
              <input
                id={`g-${prof.id}`}
                type="number"
                inputmode="decimal"
                min="0"
                step="0.01"
                value={Number(perGram.toFixed(4))}
                onchange={(e) =>
                  handleInlineGramPriceChange(prof, (e.currentTarget as HTMLInputElement).value)}
                class="w-24 min-h-[40px] px-2.5 rounded-lg bg-black border border-[#1E2229] font-mono text-xs tabular-nums text-[#00AE42] text-right focus:outline-none focus:border-[#00AE42]"
              />
            </div>

            <button
              type="button"
              onclick={() => onSetActiveProfile(prof.id)}
              disabled={isActive}
              class="min-h-[40px] px-3 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer {isActive
                ? 'border-[#00AE42]/40 bg-[#00AE42]/10 text-[#00AE42] cursor-default'
                : 'border-[#1E2229] bg-black text-[#B4BCC8] hover:text-white hover:border-[#2B313B]'}"
            >
              {isActive ? 'Aktif' : 'Varsayılan Yap'}
            </button>

            {#if profiles.length > 1}
              <button
                type="button"
                onclick={() => onDeleteProfile(prof.id)}
                aria-label={`${prof.name} profilini sil`}
                class="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[#1E2229] bg-black text-[#7C8594] hover:text-red-400 hover:border-red-500/40 transition-colors cursor-pointer"
              >
                <Icon name="trash" size={15} />
              </button>
            {/if}
          </div>
        </div>
      {/each}
    </div>
  </section>
</div>
