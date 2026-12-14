<script lang="ts">
  import { onMount } from 'svelte';
  import ApiExplorerView from './components/ApiExplorerView.svelte';
  import BasketDrawer from './components/BasketDrawer.svelte';
  import CostStudio from './components/CostStudio.svelte';
  import FavoritesView from './components/FavoritesView.svelte';
  import Icon from './components/Icon.svelte';
  import ModelCard from './components/ModelCard.svelte';
  import ModelDetailDrawer from './components/ModelDetailDrawer.svelte';
  import ProfilesView from './components/ProfilesView.svelte';
  import TopBar, { type ActiveTab } from './components/TopBar.svelte';
  import WorkerSetupModal from './components/WorkerSetupModal.svelte';
  import { api, type CategoriesResponse } from './lib/api.ts';
  import { calculatePrintCost, CURRENCY_SYMBOLS } from './lib/costEngine.ts';
  import {
    buildSettingsBackup,
    getSavedProxySecret,
    getSavedWorkerUrl,
    isUsingRemoteWorker,
    localStore,
    parseAndSanitizeBackup,
    saveProxySecret,
    saveWorkerUrl,
  } from './lib/localStore.ts';
  import type {
    BasketItem,
    CostConfig,
    FavoriteItem,
    FilamentProfile,
    MakerModel,
    ModelPrintProfile,
  } from './lib/types.ts';

  // Navigation & overlay state
  let activeTab = $state<ActiveTab>('discover');
  let mobileStudioOpen = $state(false);
  let basketOpen = $state(false);
  let filtersOpen = $state(false);
  let selectedModel = $state<MakerModel | null>(null);
  let workerUrl = $state('');
  let proxySecret = $state('');
  let workerSetupOpen = $state(false);

  // Persistent SQLite state
  let config = $state<CostConfig>({
    id: 1,
    electricityPriceKwh: 3.6,
    printerPowerWatts: 120,
    wastePercent: 10,
    hourlyWearTry: 5,
    profitMarginPercent: 35,
    currency: 'TRY',
    usdRate: 38.5,
    eurRate: 41.8,
    activeProfileId: 1,
    autoMatchMaterial: true,
  });

  let profiles = $state<FilamentProfile[]>([]);
  let favorites = $state<FavoriteItem[]>([]);
  let basket = $state<BasketItem[]>([]);
  let meta = $state<CategoriesResponse>({
    categories: [
      { id: '', label: 'Tümü' },
      { id: '701', label: 'Düzenleyici & Ev' },
      { id: '601', label: 'Alet & Hobi' },
      { id: '301', label: 'Oyun & Oyuncak' },
      { id: '401', label: 'Ev Dekoru' },
      { id: '201', label: 'Teknoloji & Aksesuar' },
      { id: '801', label: '3D Yazıcı Parçaları' },
    ],
    printers: ['A1', 'A1 mini', 'P1S', 'P1P', 'X1C', 'X1E', 'H2D'],
    nozzles: [0.2, 0.4, 0.6, 0.8],
    sorts: [
      { id: 'hotScore', label: 'Popüler / Trend', remote: true },
      { id: 'downloadCount', label: 'En Çok İndirilen', remote: true },
      { id: 'printCount', label: 'En Çok Basılan', remote: true },
      { id: 'likeCount', label: 'En Çok Beğenilen', remote: true },
      { id: 'createTime', label: 'En Yeni Modeller', remote: true },
      { id: 'cost_asc', label: 'Maliyet: En Ucuz', remote: false },
      { id: 'cost_desc', label: 'Maliyet: En Pahalı', remote: false },
      { id: 'weight_asc', label: 'Gramaj: En Hafif', remote: false },
      { id: 'weight_desc', label: 'Gramaj: En Ağır', remote: false },
      { id: 'time_asc', label: 'Süre: En Hızlı Baskı', remote: false },
    ],
  });

  // Search & filter state
  let searchInput = $state('');
  let activeQuery = $state('');
  let category = $state('');
  let sort = $state('hotScore');
  let printer = $state('');
  let nozzle = $state('');
  let multicolor = $state<'all' | 'single' | 'multi'>('all');
  let maxGrams = $state<string>('');
  let maxMinutes = $state<string>('');
  let maxCost = $state<string>('');
  let printableOnly = $state(true);

  let models = $state<MakerModel[]>([]);
  let totalFound = $state(0);
  let offset = $state(0);
  let hasMore = $state(false);
  let loading = $state(true);
  let loadingMore = $state(false);
  let searchError = $state('');
  let loadMoreSentinel = $state<HTMLDivElement | null>(null);
  let searchSeq = 0;

  const quickTags = ['Gridfinity', 'Organizer', 'Bambu A1', 'Phone Stand', 'Keychain', 'Planter'];

  const favoriteIds = $derived(new Set(favorites.map((f) => f.modelId)));
  const basketModelIds = $derived(new Set(basket.map((b) => b.modelId)));
  const totalBasketQty = $derived(basket.reduce((acc, b) => acc + b.quantity, 0));

  const activeProfile = $derived(
    profiles.find((p) => p.id === config.activeProfileId) ?? profiles[0]
  );

  let lastSearchedFilterSignature = $state('|||all||||true');

  const currentFilterSignature = $derived(
    [printer, nozzle, multicolor, maxGrams, maxMinutes, maxCost, String(printableOnly)].join('|')
  );

  const hasQueryChanged = $derived(searchInput.trim() !== activeQuery);
  const hasFilterChanged = $derived(currentFilterSignature !== lastSearchedFilterSignature);
  const needsSearchRefresh = $derived(hasQueryChanged || hasFilterChanged);

  const activeFiltersCount = $derived(
    (printer ? 1 : 0) +
      (nozzle ? 1 : 0) +
      (multicolor !== 'all' ? 1 : 0) +
      (maxGrams ? 1 : 0) +
      (maxMinutes ? 1 : 0) +
      (maxCost ? 1 : 0) +
      (!printableOnly ? 1 : 0)
  );

  // Reactive client-side filter + cost/gram/time re-sort so changing TL/kg updates order instantly!
  const displayedModels = $derived.by(() => {
    const list = models.filter((m) => {
      if (printableOnly && (!m.isPrintable || m.weightG <= 0)) return false;
      if (printer && !m.printerModels.some((pm) => pm.toLowerCase().includes(printer.toLowerCase()))) {
        return false;
      }
      if (nozzle && !m.nozzleDiameters.some((n) => Math.abs(n - Number(nozzle)) < 0.05)) {
        return false;
      }
      if (multicolor === 'multi' && m.filamentCount <= 1) return false;
      if (multicolor === 'single' && m.filamentCount > 1) return false;

      const mg = Number(maxGrams);
      if (maxGrams && Number.isFinite(mg) && mg > 0 && (m.weightG <= 0 || m.weightG > mg)) {
        return false;
      }
      const mm = Number(maxMinutes);
      if (maxMinutes && Number.isFinite(mm) && mm > 0 && (m.printSeconds <= 0 || m.printSeconds / 60 > mm)) {
        return false;
      }
      const mc = Number(maxCost);
      if (maxCost && Number.isFinite(mc) && mc > 0) {
        const c = calculatePrintCost({
          weightG: m.weightG,
          printSeconds: m.printSeconds,
          filaments: m.filaments,
          config,
          profiles,
        });
        if (c.productionCostDisplay <= 0 || c.productionCostDisplay > mc) return false;
      }
      return true;
    });

    if (
      sort === 'cost_asc' ||
      sort === 'cost_desc' ||
      sort === 'weight_asc' ||
      sort === 'weight_desc' ||
      sort === 'time_asc'
    ) {
      const scored = list.map((m) => ({
        m,
        costTry: calculatePrintCost({
          weightG: m.weightG,
          printSeconds: m.printSeconds,
          filaments: m.filaments,
          config,
          profiles,
        }).productionCostTry,
      }));
      scored.sort((a, b) => {
        if (sort === 'cost_asc') return (a.costTry || 1e9) - (b.costTry || 1e9);
        if (sort === 'cost_desc') return b.costTry - a.costTry;
        if (sort === 'weight_asc') return (a.m.weightG || 1e9) - (b.m.weightG || 1e9);
        if (sort === 'weight_desc') return b.m.weightG - a.m.weightG;
        return (a.m.printSeconds || 1e9) - (b.m.printSeconds || 1e9);
      });
      return scored.map((s) => s.m);
    }

    return list;
  });

  // Immediate localStorage persistence (+ debounced HTTP sync for local SQLite server)
  let configTimer: ReturnType<typeof setTimeout> | null = null;
  function handleConfigChange(patch: Partial<CostConfig>) {
    config = { ...config, ...patch };
    localStore.updateConfig(config);
    if (isUsingRemoteWorker()) return;
    if (configTimer) clearTimeout(configTimer);
    configTimer = setTimeout(() => {
      api.updateConfig(config).catch(() => {});
    }, 280);
  }

  let profilePriceTimer: ReturnType<typeof setTimeout> | null = null;
  function handleProfilePriceChange(profileId: number, pricePerKgTry: number) {
    profiles = profiles.map((p) => (p.id === profileId ? { ...p, pricePerKgTry } : p));
    if (isUsingRemoteWorker()) {
      localStore.updateProfile(profileId, { pricePerKgTry });
      return;
    }
    if (profilePriceTimer) clearTimeout(profilePriceTimer);
    profilePriceTimer = setTimeout(() => {
      api.updateProfile(profileId, { pricePerKgTry }).catch(() => {});
    }, 300);
  }

  function handleExportSettings() {
    const payload = buildSettingsBackup({
      config,
      profiles,
      favorites,
      basket,
      workerUrl,
      proxySecret,
    });
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const dateTag = new Date().toISOString().slice(0, 10);
    const a = document.createElement('a');
    a.href = url;
    a.download = `makermetre-ayarlar-${dateTag}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handleImportSettings(file: File): Promise<string> {
    if (file.size > 2_000_000) {
      throw new Error('Yedek dosyası çok büyük (en fazla 2 MB desteklenir).');
    }
    const text = await file.text();
    const sanitized = parseAndSanitizeBackup(text);

    let workerUpdated = false;
    if (sanitized.workerUrl) {
      workerUrl = saveWorkerUrl(sanitized.workerUrl);
      workerUpdated = true;
    }
    if (sanitized.proxySecret) {
      proxySecret = saveProxySecret(sanitized.proxySecret);
      workerUpdated = true;
    }

    const restored = await api.importSettingsBackup(sanitized);
    config = restored.config;
    profiles = restored.profiles;
    favorites = restored.favorites;
    basket = restored.basket;

    if (workerUpdated) {
      runSearch(true);
    }

    const extra = workerUpdated ? ', Worker ayarları' : '';
    return `Yedek yüklendi · ${restored.profiles.length} makara, ${restored.favorites.length} favori, ${restored.basket.length} sepet öğesi${extra}.`;
  }

  async function handleResetSettings() {
    const reset = await api.resetCostSettings();
    config = reset.config;
    profiles = reset.profiles;
  }

  async function runSearch(reset = true) {
    if (!reset && (loading || loadingMore || !hasMore)) return;

    const seq = ++searchSeq;
    if (reset) {
      loading = true;
      loadingMore = false;
      offset = 0;
      hasMore = false;
    } else {
      loadingMore = true;
    }
    searchError = '';

    const remoteOrder =
      sort === 'hotScore' ||
      sort === 'downloadCount' ||
      sort === 'likeCount' ||
      sort === 'createTime' ||
      sort === 'printCount'
        ? sort
        : 'hotScore';

    try {
      const hasNarrowFilters =
        Boolean(printer || nozzle || maxGrams || maxMinutes || maxCost) || multicolor !== 'all';
      const pageLimit = hasNarrowFilters ? 24 : 16;
      const res = await api.searchModels({
        q: activeQuery,
        category,
        orderBy: remoteOrder,
        sort: remoteOrder,
        limit: pageLimit,
        offset: reset ? 0 : offset,
      });

      // Ignore stale responses if a newer search started while waiting
      if (seq !== searchSeq) return;

      totalFound = res.total;
      if (reset) {
        models = res.hits;
        offset = res.hits.length;
        lastSearchedFilterSignature = currentFilterSignature;
        hasMore = res.hits.length > 0 && offset < res.total;
      } else {
        const existingIds = new Set(models.map((m) => m.id));
        const uniqueNext = res.hits.filter((h) => !existingIds.has(h.id));
        models = [...models, ...uniqueNext];
        offset += res.hits.length;
        hasMore = res.hits.length > 0 && uniqueNext.length > 0 && offset < res.total;
      }
    } catch (err) {
      if (seq !== searchSeq) return;
      searchError = err instanceof Error ? err.message : 'MakerWorld verileri alınamadı.';
    } finally {
      if (seq === searchSeq) {
        loading = false;
        loadingMore = false;
      }
    }
  }

  // Infinite scroll: automatically fetch next page when sentinel approaches viewport
  $effect(() => {
    const el = loadMoreSentinel;
    if (!el || activeTab !== 'discover' || !hasMore || loading || loadingMore || Boolean(searchError)) {
      return;
    }
    if (typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          runSearch(false);
        }
      },
      { rootMargin: '450px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  });

  function submitSearch(e?: SubmitEvent) {
    e?.preventDefault();
    activeQuery = searchInput.trim();
    runSearch(true);
  }

  function applyQuickTag(tag: string) {
    searchInput = tag;
    activeQuery = tag;
    runSearch(true);
  }

  function selectCategory(catId: string) {
    category = catId;
    runSearch(true);
  }

  function handleSortChange(nextSort: string) {
    const prevRemote =
      sort === 'hotScore' ||
      sort === 'downloadCount' ||
      sort === 'likeCount' ||
      sort === 'createTime' ||
      sort === 'printCount';
    const nextRemote =
      nextSort === 'hotScore' ||
      nextSort === 'downloadCount' ||
      nextSort === 'likeCount' ||
      nextSort === 'createTime' ||
      nextSort === 'printCount';

    sort = nextSort;
    if (nextRemote && (!prevRemote || nextSort !== sort || true)) {
      runSearch(true);
    }
  }

  function resetAllFilters() {
    searchInput = '';
    activeQuery = '';
    category = '';
    printer = '';
    nozzle = '';
    multicolor = 'all';
    maxGrams = '';
    maxMinutes = '';
    maxCost = '';
    printableOnly = true;
    sort = 'hotScore';
    runSearch(true);
  }

  async function toggleFavorite(model: MakerModel, profile?: ModelPrintProfile) {
    if (favoriteIds.has(model.id)) {
      favorites = favorites.filter((f) => f.modelId !== model.id);
      await api.removeFavorite(model.id).catch(() => {});
    } else {
      const saved = await api.addFavorite({
        modelId: model.id,
        profileId: profile?.id ?? model.defaultProfileId,
        title: model.title,
        slug: model.slug,
        cover: model.cover,
        creatorName: model.creator.name,
        weightG: profile?.weightG ?? model.weightG,
        printSeconds: profile?.printSeconds ?? model.printSeconds,
        filamentsJson: JSON.stringify(profile?.filaments ?? model.filaments),
      });
      favorites = [saved, ...favorites.filter((f) => f.modelId !== saved.modelId)];
    }
  }

  async function addModelToBasket(
    model: MakerModel,
    profile: ModelPrintProfile | null = null,
    quantity = 1
  ) {
    const activeProf =
      profile ?? model.profiles.find((p) => p.id === model.defaultProfileId) ?? model.profiles[0] ?? null;
    await api.addToBasket({
      modelId: model.id,
      profileId: activeProf?.id ?? model.defaultProfileId,
      profileTitle: activeProf?.title ?? '',
      title: model.title,
      slug: model.slug,
      cover: model.cover,
      weightG: activeProf?.weightG ?? model.weightG,
      printSeconds: activeProf?.printSeconds ?? model.printSeconds,
      filamentsJson: JSON.stringify(activeProf?.filaments ?? model.filaments),
      quantity,
    });
    const refreshed = await api.getBasket();
    basket = refreshed.items;
  }

  async function removeModelFromBasket(modelId: number) {
    const matching = basket.filter((b) => b.modelId === modelId);
    if (matching.length === 0) return;
    basket = basket.filter((b) => b.modelId !== modelId);
    await Promise.all(matching.map((item) => api.removeBasketItem(item.id).catch(() => {})));
  }

  async function toggleModelInBasket(model: MakerModel) {
    if (basketModelIds.has(model.id)) {
      await removeModelFromBasket(model.id);
    } else {
      await addModelToBasket(model);
    }
  }

  async function toggleFavoriteInBasket(fav: FavoriteItem) {
    if (basketModelIds.has(fav.modelId)) {
      await removeModelFromBasket(fav.modelId);
      return;
    }
    await api.addToBasket({
      modelId: fav.modelId,
      profileId: fav.profileId,
      title: fav.title,
      slug: fav.slug,
      cover: fav.cover,
      weightG: fav.weightG,
      printSeconds: fav.printSeconds,
      filamentsJson: fav.filamentsJson,
      quantity: 1,
    });
    const refreshed = await api.getBasket();
    basket = refreshed.items;
  }

  async function openModelById(modelId: number) {
    const local = models.find((m) => m.id === modelId);
    if (local) {
      selectedModel = local;
      return;
    }
    try {
      selectedModel = await api.getModelDetail(modelId);
    } catch {
      // ignore
    }
  }

  async function handleCreateProfile(input: {
    name: string;
    material: string;
    brand: string;
    colorHex: string;
    pricePerKgTry: number;
    spoolWeightG: number;
    isDefault: boolean;
  }) {
    const created = await api.createProfile(input);
    profiles = [...profiles, created];
    if (created.isDefault) {
      config = await api.getConfig();
    }
  }

  async function handleUpdateProfile(
    id: number,
    patch: Partial<Omit<FilamentProfile, 'id' | 'createdAt'>>
  ) {
    const updated = await api.updateProfile(id, patch);
    profiles = profiles.map((p) => (p.id === id ? updated : p));
  }

  async function handleDeleteProfile(id: number) {
    await api.deleteProfile(id);
    const [profRes, cfgRes] = await Promise.all([api.getProfiles(), api.getConfig()]);
    profiles = profRes.profiles;
    config = cfgRes;
  }

  async function bootstrapApp() {
    loading = true;
    searchError = '';
    try {
      const [cfgRes, profRes, favRes, bskRes, catRes] = await Promise.all([
        api.getConfig(),
        api.getProfiles(),
        api.getFavorites(),
        api.getBasket(),
        api.getCategories(),
      ]);
      config = cfgRes;
      profiles = profRes.profiles;
      favorites = favRes.favorites;
      basket = bskRes.items;
      meta = catRes;
    } catch {
      // keep sane defaults and let runSearch report connection error if unreachable
    }
    await runSearch(true);
  }

  function handleWorkerConnected(savedUrl: string, savedSecret: string) {
    workerUrl = savedUrl;
    proxySecret = savedSecret;
    workerSetupOpen = false;
    bootstrapApp();
  }

  onMount(async () => {
    const saved = getSavedWorkerUrl();
    proxySecret = getSavedProxySecret();
    if (!saved) {
      loading = false;
      workerSetupOpen = true;
      return;
    }
    workerUrl = saved;
    await bootstrapApp();
  });
</script>

<div class="min-h-dvh bg-black text-[#F3F5F7] flex flex-col">
  <TopBar
    {activeTab}
    basketCount={totalBasketQty}
    favoritesCount={favorites.length}
    onSelectTab={(tab) => (activeTab = tab)}
    onOpenBasket={() => (basketOpen = true)}
  />

  <!-- Main Workspace -->
  <div class="flex-1 flex max-w-[1680px] w-full mx-auto">
    <!-- Desktop Persistent Left Cost Studio Rail (>= 1280px) -->
    {#if activeTab === 'discover' || activeTab === 'favorites'}
      <aside class="hidden xl:block w-[284px] shrink-0 border-r border-[#1E2229] sticky top-14 h-[calc(100dvh-3.5rem)]">
        <CostStudio
          {config}
          {profiles}
          {workerUrl}
          {proxySecret}
          onConfigChange={handleConfigChange}
          onProfilePriceChange={handleProfilePriceChange}
          onOpenProfilesTab={() => (activeTab = 'profiles')}
          onOpenWorkerSetup={() => (workerSetupOpen = true)}
          onExportSettings={handleExportSettings}
          onImportSettings={handleImportSettings}
        />
      </aside>
    {/if}

    <!-- Main Viewport -->
    <main class="flex-1 min-w-0">
      {#if activeTab === 'discover'}
        <div class="px-4 lg:px-6 py-5 space-y-5">
          <!-- Mobile / Tablet Quick Cost Summary + Slide-over Studio Trigger (< 1280px) -->
          <div class="xl:hidden rounded-xl border border-[#1E2229] bg-[#0A0B0D] px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div class="min-w-0 text-xs">
              <div class="font-medium text-white truncate">
                {activeProfile?.name ?? 'Standart PLA'}
              </div>
              <div class="font-mono tabular-nums text-[#8C95A6] mt-0.5 truncate">
                {activeProfile?.pricePerKgTry ?? 650} ₺/kg · Fire %{config.wastePercent} · Kâr +%{config.profitMarginPercent}
              </div>
            </div>
            <button
              type="button"
              onclick={() => (mobileStudioOpen = true)}
              class="min-h-[44px] px-3.5 rounded-lg border border-[#00AE42]/50 bg-[#00AE42]/12 text-[#00AE42] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Icon name="sliders" size={15} />
              <span>Maliyet Ayarları</span>
            </button>
          </div>

          <!-- Search + Sort + Filter Controls -->
          <section class="space-y-3.5">
            <form onsubmit={submitSearch} class="flex flex-col sm:flex-row gap-2.5">
              <div class="relative flex-1">
                <span class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7C8594]">
                  <Icon name="search" size={17} />
                </span>
                <input
                  type="search"
                  bind:value={searchInput}
                  placeholder="MakerWorld'de model ara (ör. gridfinity, kulaklık standı, organizer)..."
                  class="w-full min-h-[44px] pl-10 pr-36 rounded-xl bg-[#0A0B0D] border text-sm text-white placeholder-[#5D6676] focus:outline-none transition-colors {needsSearchRefresh
                    ? 'border-[#00AE42]'
                    : 'border-[#1E2229] focus:border-[#00AE42]'}"
                />
                <button
                  type="submit"
                  class="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[34px] px-3.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer {needsSearchRefresh
                    ? 'bg-[#00C24A] text-black ring-2 ring-[#00AE42]/50 shadow-[0_0_16px_rgba(0,174,66,0.45)]'
                    : 'bg-[#00AE42] hover:bg-[#00C24A] text-black'}"
                >
                  {needsSearchRefresh ? 'Yeniden Ara' : 'Ara'}
                </button>
              </div>

              <div class="flex items-center gap-2">
                <!-- Sort Dropdown -->
                <div class="relative flex-1 sm:flex-none">
                  <select
                    aria-label="Sıralama ölçütü"
                    value={sort}
                    onchange={(e) => handleSortChange((e.currentTarget as HTMLSelectElement).value)}
                    class="w-full sm:w-48 min-h-[44px] px-3 rounded-xl bg-[#0A0B0D] border border-[#1E2229] text-xs sm:text-sm text-white focus:outline-none focus:border-[#00AE42] cursor-pointer"
                  >
                    {#each meta.sorts as s (s.id)}
                      <option value={s.id}>{s.label}</option>
                    {/each}
                  </select>
                </div>

                <!-- Advanced Filters Toggle -->
                <button
                  type="button"
                  onclick={() => (filtersOpen = !filtersOpen)}
                  class="min-h-[44px] px-3.5 rounded-xl border text-xs sm:text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer {filtersOpen || activeFiltersCount > 0
                    ? 'border-[#00AE42] bg-[#00AE42]/12 text-[#00AE42]'
                    : 'border-[#1E2229] bg-[#0A0B0D] text-[#B4BCC8] hover:text-white'}"
                >
                  <Icon name="filter" size={15} />
                  <span>Filtreler</span>
                  {#if activeFiltersCount > 0}
                    <span class="font-mono text-xs tabular-nums">({activeFiltersCount})</span>
                  {/if}
                </button>
              </div>
            </form>

            <!-- Category Horizontal Scroll Rail + Quick Searches -->
            <div class="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {#each meta.categories as cat (cat.id)}
                <button
                  type="button"
                  onclick={() => selectCategory(cat.id)}
                  class="min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer {category === cat.id
                    ? 'bg-white text-black font-semibold'
                    : 'bg-[#0A0B0D] border border-[#1E2229] text-[#8C95A6] hover:text-white hover:border-[#2B313B]'}"
                >
                  {cat.label}
                </button>
              {/each}
            </div>

            <!-- Collapsible Advanced Filters Panel -->
            {#if filtersOpen}
              <div class="rounded-xl border border-[#1E2229] bg-[#0A0B0D] p-4 space-y-4">
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-3">
                  <div>
                    <label for="f-printer" class="block text-xs text-[#7C8594] mb-1">Yazıcı Modeli</label>
                    <select
                      id="f-printer"
                      bind:value={printer}
                      class="w-full min-h-[40px] px-2.5 rounded-lg bg-black border border-[#1E2229] text-xs text-white focus:outline-none focus:border-[#00AE42]"
                    >
                      <option value="">Tüm Yazıcılar</option>
                      {#each meta.printers as p (p)}
                        <option value={p}>{p}</option>
                      {/each}
                    </select>
                  </div>

                  <div>
                    <label for="f-nozzle" class="block text-xs text-[#7C8594] mb-1">Nozul Çapı</label>
                    <select
                      id="f-nozzle"
                      bind:value={nozzle}
                      class="w-full min-h-[40px] px-2.5 rounded-lg bg-black border border-[#1E2229] text-xs text-white focus:outline-none focus:border-[#00AE42]"
                    >
                      <option value="">Tümü</option>
                      {#each meta.nozzles as n (n)}
                        <option value={String(n)}>{n} mm</option>
                      {/each}
                    </select>
                  </div>

                  <div>
                    <label for="f-color" class="block text-xs text-[#7C8594] mb-1">Renk / AMS</label>
                    <select
                      id="f-color"
                      bind:value={multicolor}
                      class="w-full min-h-[40px] px-2.5 rounded-lg bg-black border border-[#1E2229] text-xs text-white focus:outline-none focus:border-[#00AE42]"
                    >
                      <option value="all">Tümü</option>
                      <option value="single">Tek Renk</option>
                      <option value="multi">Çok Renkli (AMS)</option>
                    </select>
                  </div>

                  <div>
                    <label for="f-grams" class="block text-xs text-[#7C8594] mb-1">Maks. Filament (g)</label>
                    <input
                      id="f-grams"
                      type="number"
                      inputmode="numeric"
                      min="1"
                      placeholder="Örn. 150"
                      bind:value={maxGrams}
                      class="w-full min-h-[40px] px-2.5 rounded-lg bg-black border border-[#1E2229] font-mono text-xs tabular-nums text-white placeholder-[#525B6B] focus:outline-none focus:border-[#00AE42]"
                    />
                  </div>

                  <div>
                    <label for="f-time" class="block text-xs text-[#7C8594] mb-1">Maks. Süre (dk)</label>
                    <input
                      id="f-time"
                      type="number"
                      inputmode="numeric"
                      min="1"
                      placeholder="Örn. 180"
                      bind:value={maxMinutes}
                      class="w-full min-h-[40px] px-2.5 rounded-lg bg-black border border-[#1E2229] font-mono text-xs tabular-nums text-white placeholder-[#525B6B] focus:outline-none focus:border-[#00AE42]"
                    />
                  </div>

                  <div>
                    <label for="f-cost" class="block text-xs text-[#7C8594] mb-1">
                      Maks. Maliyet ({CURRENCY_SYMBOLS[config.currency]})
                    </label>
                    <input
                      id="f-cost"
                      type="number"
                      inputmode="decimal"
                      min="1"
                      placeholder="Örn. 200"
                      bind:value={maxCost}
                      class="w-full min-h-[40px] px-2.5 rounded-lg bg-black border border-[#1E2229] font-mono text-xs tabular-nums text-white placeholder-[#525B6B] focus:outline-none focus:border-[#00AE42]"
                    />
                  </div>
                </div>

                <div class="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1E2229]">
                  <label class="inline-flex items-center gap-2 text-xs text-[#B4BCC8] cursor-pointer">
                    <input
                      type="checkbox"
                      bind:checked={printableOnly}
                      class="h-4 w-4 rounded accent-[#00AE42] cursor-pointer"
                    />
                    <span>Sadece gramajı belli baskı profilli modelleri göster</span>
                  </label>

                  <div class="flex items-center gap-3">
                    <button
                      type="button"
                      onclick={resetAllFilters}
                      class="text-xs font-medium text-[#8C95A6] hover:text-white cursor-pointer"
                    >
                      Filtreleri Sıfırla
                    </button>
                    {#if needsSearchRefresh}
                      <button
                        type="button"
                        onclick={() => submitSearch()}
                        class="min-h-[36px] px-3.5 rounded-lg bg-[#00AE42] hover:bg-[#00C24A] text-black text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                      >
                        Sonuçları Güncelle
                      </button>
                    {/if}
                  </div>
                </div>
              </div>
            {/if}

            <!-- Highlight Notice When Query or Filters Changed -->
            {#if needsSearchRefresh && !loading}
              <div
                class="rounded-xl border border-[#00AE42]/50 bg-[#00AE42]/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3"
              >
                <p class="text-xs text-[#E2F7E9]">
                  {#if hasQueryChanged}
                    Arama metni değişti — yeni sonuçları getirmek için <strong>Yeniden Ara</strong> butonuna basın.
                  {:else}
                    Filtreler mevcut <span class="font-mono tabular-nums">{models.length}</span> modele anlık uygulandı (<span class="font-mono tabular-nums">{displayedModels.length}</span> eşleşme) — MakerWorld'den güncel filtrelerle yeni sonuç çekmek için <strong>Yeniden Ara</strong>'ya basabilirsiniz.
                  {/if}
                </p>
                <button
                  type="button"
                  onclick={() => submitSearch()}
                  class="min-h-[36px] px-3.5 rounded-lg bg-[#00AE42] hover:bg-[#00C24A] text-black text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Icon name="refresh" size={13} />
                  <span>Yeniden Ara</span>
                </button>
              </div>
            {/if}

            <!-- Quiet Result Summary & Quick Topic Shortcuts -->
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-[#7C8594]">
              <div class="flex items-center gap-2">
                {#if loading}
                  <span>MakerWorld canlı kataloğu ve baskı profilleri yükleniyor...</span>
                {:else}
                  <span class="font-mono tabular-nums text-[#B4BCC8]">
                    {displayedModels.length} model gösteriliyor
                  </span>
                  {#if totalFound > 0}
                    <span aria-hidden="true">·</span>
                    <span class="font-mono tabular-nums">
                      toplam {totalFound.toLocaleString('tr-TR')} sonuç
                    </span>
                  {/if}
                  {#if activeQuery}
                    <span aria-hidden="true">·</span>
                    <span class="text-white">"{activeQuery}"</span>
                    <button
                      type="button"
                      onclick={() => {
                        searchInput = '';
                        activeQuery = '';
                        runSearch(true);
                      }}
                      class="text-[#00AE42] hover:underline cursor-pointer"
                    >
                      Temizle
                    </button>
                  {/if}
                {/if}
              </div>

              <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                <span class="shrink-0">Hızlı ara:</span>
                {#each quickTags as tag (tag)}
                  <button
                    type="button"
                    onclick={() => applyQuickTag(tag)}
                    class="text-xs text-[#B4BCC8] hover:text-[#00AE42] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {tag}
                  </button>
                  {#if tag !== quickTags[quickTags.length - 1]}
                    <span aria-hidden="true">·</span>
                  {/if}
                {/each}
              </div>
            </div>
          </section>

          <!-- Error Banner -->
          {#if searchError}
            <div class="rounded-xl border border-red-500/40 bg-red-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
              <div class="text-sm text-red-200">{searchError}</div>
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  onclick={() => (workerSetupOpen = true)}
                  class="min-h-[40px] px-3.5 rounded-lg border border-white/15 bg-black/50 hover:bg-black text-xs font-medium text-white cursor-pointer"
                >
                  Worker Ayarları
                </button>
                <button
                  type="button"
                  onclick={() => runSearch(true)}
                  class="min-h-[40px] px-4 rounded-lg bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Icon name="refresh" size={14} />
                  <span>Tekrar Dene</span>
                </button>
              </div>
            </div>
          {/if}

          <!-- Model Grid (Loading / Populated / Empty) -->
          {#if loading}
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
              {#each Array(8) as _, idx (idx)}
                <div class="rounded-xl border border-[#1E2229] bg-[#0A0B0D] overflow-hidden animate-pulse">
                  <div class="aspect-[4/3] bg-[#111317]"></div>
                  <div class="p-4 space-y-3">
                    <div class="h-4 w-3/4 rounded bg-[#16191F]"></div>
                    <div class="h-3 w-1/2 rounded bg-[#111317]"></div>
                    <div class="pt-3 border-t border-[#1E2229] flex justify-between">
                      <div class="h-6 w-16 rounded bg-[#16191F]"></div>
                      <div class="h-6 w-20 rounded bg-[#16191F]"></div>
                    </div>
                  </div>
                </div>
              {/each}
            </div>
          {:else if displayedModels.length === 0}
            <div class="rounded-xl border border-[#1E2229] bg-[#0A0B0D] px-6 py-16 text-center space-y-4">
              <div class="mx-auto h-12 w-12 rounded-xl border border-[#1E2229] bg-black flex items-center justify-center text-[#7C8594]">
                <Icon name="search" size={22} />
              </div>
              <div class="space-y-1">
                <h2 class="font-display text-base font-semibold text-white">Eşleşen model bulunamadı</h2>
                <p class="text-sm text-[#8C95A6] max-w-md mx-auto">
                  Seçili gramaj, maliyet veya yazıcı filtresi sonuçları daraltmış olabilir. Filtreleri gevşeterek tekrar deneyin.
                </p>
              </div>
              <button
                type="button"
                onclick={resetAllFilters}
                class="min-h-[44px] px-5 rounded-lg bg-[#00AE42] hover:bg-[#00C24A] text-black text-sm font-semibold cursor-pointer"
              >
                Tüm Filtreleri Sıfırla
              </button>
            </div>
          {:else}
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
              {#each displayedModels as model (model.id)}
                <ModelCard
                  {model}
                  {config}
                  {profiles}
                  isFavorite={favoriteIds.has(model.id)}
                  isInBasket={basketModelIds.has(model.id)}
                  onOpenDetail={(m) => (selectedModel = m)}
                  onToggleFavorite={(m) => toggleFavorite(m)}
                  onToggleBasket={(m) => toggleModelInBasket(m)}
                />
              {/each}
            </div>

            <!-- Infinite Scroll Sentinel & Loading State -->
            {#if loadingMore}
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4 pt-4">
                {#each Array(4) as _, idx (idx)}
                  <div class="rounded-xl border border-[#1E2229] bg-[#0A0B0D] overflow-hidden animate-pulse">
                    <div class="aspect-[4/3] bg-[#111317]"></div>
                    <div class="p-4 space-y-3">
                      <div class="h-4 w-3/4 rounded bg-[#16191F]"></div>
                      <div class="h-3 w-1/2 rounded bg-[#111317]"></div>
                    </div>
                  </div>
                {/each}
              </div>
              <p class="pt-4 pb-6 text-center text-xs text-[#7C8594]">
                Yeni modeller ve gramajlar yükleniyor...
              </p>
            {:else if hasMore}
              <div bind:this={loadMoreSentinel} class="pt-4 pb-8 flex flex-col items-center gap-2">
                <button
                  type="button"
                  onclick={() => runSearch(false)}
                  class="min-h-[40px] px-5 rounded-xl border border-[#1E2229] bg-[#0A0B0D] hover:border-[#00AE42] hover:text-white text-xs font-medium text-[#8C95A6] transition-colors cursor-pointer"
                >
                  {searchError ? 'Tekrar Yüklemeyi Dene' : 'Daha Fazla Model Yükle'}
                </button>
              </div>
            {:else if models.length > 0}
              <p class="pt-4 pb-8 text-center text-xs text-[#5D6676]">
                Tüm sonuçlar yüklendi
              </p>
            {/if}
          {/if}
        </div>
      {:else if activeTab === 'profiles'}
        <ProfilesView
          {profiles}
          {config}
          onCreateProfile={handleCreateProfile}
          onUpdateProfile={handleUpdateProfile}
          onDeleteProfile={handleDeleteProfile}
          onSetActiveProfile={(id) => handleConfigChange({ activeProfileId: id })}
        />
      {:else if activeTab === 'favorites'}
        <FavoritesView
          {favorites}
          {config}
          {profiles}
          {basketModelIds}
          onOpenModelById={openModelById}
          onRemoveFavorite={async (modelId) => {
            favorites = favorites.filter((f) => f.modelId !== modelId);
            await api.removeFavorite(modelId).catch(() => {});
          }}
          onToggleFavoriteBasket={toggleFavoriteInBasket}
          onGoDiscover={() => (activeTab = 'discover')}
        />
      {:else if activeTab === 'api'}
        <ApiExplorerView
          {workerUrl}
          {proxySecret}
          profilesCount={profiles.length}
          favoritesCount={favorites.length}
          basketCount={totalBasketQty}
          onWorkerSettingsSaved={handleWorkerConnected}
          onOpenWorkerSetup={() => (workerSetupOpen = true)}
          onExportSettings={handleExportSettings}
          onImportSettings={handleImportSettings}
          onResetSettings={handleResetSettings}
        />
      {/if}
    </main>
  </div>

  <!-- Mobile / Tablet Slide-Over Cost Studio Drawer (< 1280px) -->
  {#if mobileStudioOpen}
    <div
      class="xl:hidden fixed inset-0 z-50 flex bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Maliyet Stüdyosu"
    >
      <div class="w-full sm:w-[340px] max-w-full h-full border-r border-[#1E2229]">
        <CostStudio
          {config}
          {profiles}
          {workerUrl}
          {proxySecret}
          onConfigChange={handleConfigChange}
          onProfilePriceChange={handleProfilePriceChange}
          onOpenProfilesTab={() => {
            mobileStudioOpen = false;
            activeTab = 'profiles';
          }}
          onOpenWorkerSetup={() => {
            mobileStudioOpen = false;
            workerSetupOpen = true;
          }}
          onExportSettings={handleExportSettings}
          onImportSettings={handleImportSettings}
          mobileClose={() => (mobileStudioOpen = false)}
        />
      </div>
      <button
        type="button"
        onclick={() => (mobileStudioOpen = false)}
        aria-label="Maliyet panelini kapat"
        class="hidden sm:block flex-1 cursor-default"
      ></button>
    </div>
  {/if}

  <!-- Model Detail Slide-Over / Full-Screen Mobile Modal -->
  <ModelDetailDrawer
    model={selectedModel}
    {config}
    {profiles}
    isFavorite={selectedModel ? favoriteIds.has(selectedModel.id) : false}
    isInBasket={selectedModel ? basketModelIds.has(selectedModel.id) : false}
    onClose={() => (selectedModel = null)}
    onToggleFavorite={toggleFavorite}
    onAddToBasket={addModelToBasket}
    onRemoveFromBasket={removeModelFromBasket}
  />

  <!-- Print Basket Slide-Over Drawer -->
  <BasketDrawer
    open={basketOpen}
    items={basket}
    {config}
    {profiles}
    onClose={() => (basketOpen = false)}
    onUpdateQty={async (id, qty) => {
      basket = basket.map((b) => (b.id === id ? { ...b, quantity: qty } : b));
      await api.updateBasketItem(id, qty).catch(() => {});
    }}
    onRemoveItem={async (id) => {
      basket = basket.filter((b) => b.id !== id);
      await api.removeBasketItem(id).catch(() => {});
    }}
    onClearBasket={async () => {
      basket = [];
      await api.clearBasket().catch(() => {});
    }}
    onOpenModelById={openModelById}
  />

  <!-- First-Run & Switchable Cloudflare Worker Settings Modal -->
  <WorkerSetupModal
    open={workerSetupOpen}
    currentUrl={workerUrl}
    currentSecret={proxySecret}
    canDismiss={Boolean(workerUrl)}
    onConnected={handleWorkerConnected}
    onClose={() => (workerSetupOpen = false)}
  />
</div>
