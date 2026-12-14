<script lang="ts">
  import workerSource from '../../cloudflare-worker/worker.js?raw';
  import {
    getApiBase,
    getWorkerAuthHeaders,
    testWorkerHealth,
    type WorkerTestResult,
  } from '../lib/api.ts';
  import {
    LOCAL_BACKEND_SENTINEL,
    normalizeWorkerUrl,
    saveProxySecret,
    saveWorkerUrl,
  } from '../lib/localStore.ts';
  import Icon from './Icon.svelte';

  interface Props {
    workerUrl: string;
    proxySecret: string;
    profilesCount: number;
    favoritesCount: number;
    basketCount: number;
    onWorkerSettingsSaved: (savedUrl: string, savedSecret: string) => void;
    onOpenWorkerSetup: () => void;
    onExportSettings: () => void;
    onImportSettings: (file: File) => Promise<string>;
    onResetSettings: () => Promise<void>;
  }

  let {
    workerUrl,
    proxySecret,
    profilesCount,
    favoritesCount,
    basketCount,
    onWorkerSettingsSaved,
    onOpenWorkerSetup,
    onExportSettings,
    onImportSettings,
    onResetSettings,
  }: Props = $props();

  let backupFileInput = $state<HTMLInputElement | null>(null);
  let backupMsg = $state('');
  let backupIsError = $state(false);
  let importingBackup = $state(false);
  let confirmReset = $state(false);
  let resetting = $state(false);

  function triggerBackupExport() {
    onExportSettings();
    backupIsError = false;
    backupMsg = 'Tüm maliyet ayarları, makaralar, favoriler ve sepet JSON dosyası olarak indirildi.';
  }

  async function handleBackupFilePicked(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    importingBackup = true;
    backupMsg = '';
    backupIsError = false;
    try {
      backupMsg = await onImportSettings(file);
    } catch (err) {
      backupIsError = true;
      backupMsg = err instanceof Error ? err.message : 'Yedek dosyası içe aktarılamadı.';
    } finally {
      importingBackup = false;
    }
  }

  async function handleConfirmReset() {
    resetting = true;
    backupMsg = '';
    backupIsError = false;
    try {
      await onResetSettings();
      confirmReset = false;
      backupMsg = 'Maliyet ayarları ve makara profilleri varsayılan değerlere sıfırlandı.';
    } catch (err) {
      backupIsError = true;
      backupMsg = err instanceof Error ? err.message : 'Ayarlar sıfırlanamadı.';
    } finally {
      resetting = false;
    }
  }

  interface ApiEndpointDoc {
    id: string;
    method: 'GET' | 'POST' | 'PUT' | 'DELETE';
    path: string;
    samplePath: string;
    title: string;
    description: string;
    sampleBody?: string;
    localOnly?: boolean;
  }

  const allEndpoints: ApiEndpointDoc[] = [
    {
      id: 'health',
      method: 'GET',
      path: '/api/v1/health',
      samplePath: '/api/v1/health',
      title: 'Worker / Sunucu Sağlık ve Şifre Kontrolü',
      description:
        'Cloudflare Worker veya yerel sunucunun ayakta olup olmadığını ve X-Proxy-Secret doğrulamasını kontrol eder.',
    },
    {
      id: 'search',
      method: 'GET',
      path: '/api/v1/search',
      samplePath: '/api/v1/search?q=gridfinity&orderBy=hotScore&limit=4',
      title: 'Canlı MakerWorld Arama ve Gramaj Hidrasyonu',
      description:
        'Anahtar kelime, kategori, sıralama ve sayfalama ile MakerWorld modellerini gerçek filament gramajı, baskı süresi ve profilleriyle döndürür.',
    },
    {
      id: 'model',
      method: 'GET',
      path: '/api/v1/models/:id',
      samplePath: '/api/v1/models/40146',
      title: 'Tekil Model, Baskı Profilleri ve Plaka Dökümü',
      description:
        'Verilen MakerWorld model ID için tüm baskı profillerini (instances), plaka bazlı gramaj/süre bilgisini, çok renkli filament dökümünü ve galeri fotoğraflarını döndürür.',
    },
    {
      id: 'categories',
      method: 'GET',
      path: '/api/v1/categories',
      samplePath: '/api/v1/categories',
      title: 'Kategori, Yazıcı ve Sıralama Listesi',
      description:
        'Desteklenen MakerWorld kategori kodları, Bambu Lab yazıcı modelleri ve sıralama anahtarlarını döndürür.',
    },
    {
      id: 'calculate',
      method: 'POST',
      path: '/api/v1/calculate',
      samplePath: '/api/v1/calculate',
      title: 'Programatik Tam Baskı Maliyeti Hesapla (Yerel Sunucu)',
      description:
        'Yerel Node.js sunucusunda gramaj, baskı süresi ve fiyat parametreleriyle tam üretim maliyetini hesaplar.',
      sampleBody: JSON.stringify(
        {
          weightG: 145,
          printMinutes: 210,
          quantity: 2,
          pricePerKgTry: 680,
          configOverrides: {
            wastePercent: 12,
            profitMarginPercent: 40,
          },
        },
        null,
        2
      ),
      localOnly: true,
    },
  ];

  // Inline Cloudflare Worker Settings state
  let editUrl = $state('');
  let editSecret = $state('');
  let showSecret = $state(false);
  let testingConn = $state(false);
  let testingLocal = $state(false);
  let connError = $state('');
  let connTestResult = $state<WorkerTestResult | null>(null);
  let savedToast = $state('');

  $effect(() => {
    editUrl = workerUrl && workerUrl !== LOCAL_BACKEND_SENTINEL ? workerUrl : '';
    editSecret = proxySecret || '';
  });

  const isRemoteWorker = $derived(Boolean(workerUrl && workerUrl !== LOCAL_BACKEND_SENTINEL));
  const endpoints = $derived(
    isRemoteWorker ? allEndpoints.filter((e) => !e.localOnly) : allEndpoints
  );

  let selectedId = $state('health');
  let customPath = $state('/api/v1/health');
  let customBody = $state('');
  let loading = $state(false);
  let responseStatus = $state<number | null>(null);
  let responseTimeMs = $state<number | null>(null);
  let responseJson = $state('');
  let copiedId = $state('');

  const selectedEndpoint = $derived(
    endpoints.find((e) => e.id === selectedId) ?? endpoints[0]
  );

  const effectiveOrigin = $derived.by(() => {
    const base = getApiBase();
    if (base) return base;
    return typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  });

  async function handleTestConnection() {
    connError = '';
    savedToast = '';
    connTestResult = null;
    if (!editUrl.trim()) {
      connError =
        'Lütfen test etmek için bir Cloudflare Worker URL girin (ör. https://makermetre-worker.kullanici.workers.dev).';
      return;
    }
    testingConn = true;
    try {
      connTestResult = await testWorkerHealth(editUrl, editSecret);
    } catch (err) {
      connError = err instanceof Error ? err.message : 'Geçersiz Worker adresi.';
    } finally {
      testingConn = false;
    }
  }

  function handleSaveWorkerSettings(e: SubmitEvent) {
    e.preventDefault();
    connError = '';
    savedToast = '';
    try {
      const normalized = normalizeWorkerUrl(editUrl);
      if (!normalized || normalized === LOCAL_BACKEND_SENTINEL) {
        connError = 'Lütfen geçerli bir https:// Cloudflare Worker adresi girin.';
        return;
      }
      const savedUrl = saveWorkerUrl(normalized);
      const savedSecret = saveProxySecret(editSecret);
      onWorkerSettingsSaved(savedUrl, savedSecret);
      savedToast = 'Cloudflare Worker ayarları localStorage içine kaydedildi.';
      setTimeout(() => (savedToast = ''), 3000);
    } catch (err) {
      connError = err instanceof Error ? err.message : 'Geçersiz Worker adresi.';
    }
  }

  async function handleSwitchLocal() {
    connError = '';
    savedToast = '';
    connTestResult = null;
    testingLocal = true;
    try {
      const res = await testWorkerHealth(LOCAL_BACKEND_SENTINEL);
      if (!res.ok) {
        connError =
          'Bu alan adında yerel Node.js sunucusu algılanmadı. Cloudflare Worker URL kullanın.';
        return;
      }
      const savedUrl = saveWorkerUrl(LOCAL_BACKEND_SENTINEL);
      const savedSecret = saveProxySecret('');
      onWorkerSettingsSaved(savedUrl, savedSecret);
      savedToast = 'Yerel sunucu bağlantısına geçildi.';
      setTimeout(() => (savedToast = ''), 3000);
    } finally {
      testingLocal = false;
    }
  }

  function selectEndpoint(ep: ApiEndpointDoc) {
    selectedId = ep.id;
    customPath = ep.samplePath;
    customBody = ep.sampleBody ?? '';
    responseJson = '';
    responseStatus = null;
    responseTimeMs = null;
  }

  function buildFullUrl(pathVal: string): string {
    if (/^https?:\/\//i.test(pathVal)) return pathVal;
    const cleanPath = pathVal.startsWith('/') ? pathVal : `/${pathVal}`;
    return `${effectiveOrigin}${cleanPath}`;
  }

  function buildCurl(ep: ApiEndpointDoc, pathOverride?: string, bodyOverride?: string): string {
    const fullUrl = buildFullUrl(pathOverride ?? ep.samplePath);
    const secretHeader =
      isRemoteWorker && proxySecret.trim() ? ' -H "X-Proxy-Secret: <PROXY_SECRET>"' : '';
    if (ep.method === 'POST' || ep.method === 'PUT') {
      const payload = (bodyOverride ?? ep.sampleBody ?? '{}').replace(/\n\s*/g, ' ');
      return `curl -X ${ep.method} "${fullUrl}"${secretHeader} -H "Content-Type: application/json" -d '${payload}'`;
    }
    return `curl "${fullUrl}"${secretHeader}`;
  }

  async function copyText(text: string, id: string) {
    try {
      await navigator.clipboard.writeText(text);
      copiedId = id;
      setTimeout(() => (copiedId = ''), 1500);
    } catch {
      // clipboard unavailable
    }
  }

  async function runLiveTest() {
    loading = true;
    responseJson = '';
    const start = performance.now();
    try {
      const targetUrl = buildFullUrl(customPath);
      const isSimpleGet = selectedEndpoint.method === 'GET';
      const authHeaders = isRemoteWorker ? getWorkerAuthHeaders(proxySecret) : {};
      const init: RequestInit = {
        method: selectedEndpoint.method,
        headers: {
          ...(isSimpleGet ? { Accept: 'application/json' } : { 'Content-Type': 'application/json' }),
          ...authHeaders,
        },
      };
      if (selectedEndpoint.method === 'POST' || selectedEndpoint.method === 'PUT') {
        init.body = customBody || '{}';
      }
      const res = await fetch(targetUrl, init);
      responseStatus = res.status;
      responseTimeMs = Math.round(performance.now() - start);
      const data = await res.json();
      responseJson = JSON.stringify(data, null, 2);
    } catch (err) {
      responseStatus = 0;
      responseTimeMs = Math.round(performance.now() - start);
      responseJson = JSON.stringify(
        { error: err instanceof Error ? err.message : 'İstek başarısız' },
        null,
        2
      );
    } finally {
      loading = false;
    }
  }
</script>

<div class="max-w-6xl mx-auto px-4 lg:px-8 py-6 space-y-6">
  <div class="flex flex-col md:flex-row md:items-end justify-between gap-4">
    <div>
      <h1 class="font-display text-2xl font-bold text-white">Cloudflare Worker Ayarları ve API</h1>
      <p class="text-sm text-[#8C95A6] mt-1">
        Worker adresinizi ve opsiyonel <code class="font-mono text-[#B4BCC8]">X-Proxy-Secret</code> şifrenizi düzenleyin, bağlantıyı test edin veya API uçlarını canlı deneyin.
      </p>
    </div>
    <div class="flex flex-wrap items-center gap-2 shrink-0">
      <button
        type="button"
        onclick={() => copyText(workerSource, 'worker-code')}
        class="min-h-[40px] px-3.5 rounded-lg border border-[#1E2229] bg-[#0A0B0D] hover:border-[#2B313B] text-xs font-medium text-[#B4BCC8] hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
      >
        <Icon name={copiedId === 'worker-code' ? 'check' : 'copy'} size={14} />
        <span>{copiedId === 'worker-code' ? 'Worker Kodu Kopyalandı' : 'Worker Kodunu Kopyala'}</span>
      </button>
      <button
        type="button"
        onclick={onOpenWorkerSetup}
        class="min-h-[40px] px-3.5 rounded-lg border border-[#1E2229] bg-[#0A0B0D] hover:border-[#2B313B] text-xs font-medium text-[#B4BCC8] hover:text-white whitespace-nowrap cursor-pointer"
      >
        Kurulum Rehberi
      </button>
    </div>
  </div>

  <!-- Editable Cloudflare Worker Settings Panel -->
  <section class="rounded-xl border border-[#1E2229] bg-[#0A0B0D] p-5 space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 class="font-display text-base font-semibold text-white">Cloudflare Worker Bağlantı Ayarları</h2>
        <p class="text-xs text-[#7C8594] mt-0.5">
          Aktif bağlantı:
          <span class="font-mono text-[#B4BCC8]">
            {isRemoteWorker ? workerUrl : `Yerel Sunucu (${effectiveOrigin})`}
          </span>
          {#if isRemoteWorker}
            <span aria-hidden="true"> · </span>
            <span class={proxySecret ? 'text-[#00AE42]' : 'text-[#8C95A6]'}>
              {proxySecret ? 'X-Proxy-Secret kayıtlı' : 'Şifresiz mod'}
            </span>
          {/if}
        </p>
      </div>
      {#if isRemoteWorker}
        <button
          type="button"
          onclick={handleSwitchLocal}
          disabled={testingLocal}
          class="text-xs text-[#8C95A6] hover:text-white cursor-pointer"
        >
          {testingLocal ? 'Kontrol ediliyor...' : 'Yerel sunucuya geç'}
        </button>
      {/if}
    </div>

    <form onsubmit={handleSaveWorkerSettings} class="space-y-4">
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <div>
          <label for="settings-worker-url" class="block text-xs font-medium text-[#B4BCC8] mb-1.5">
            Cloudflare Worker URL
          </label>
          <input
            id="settings-worker-url"
            type="url"
            bind:value={editUrl}
            oninput={() => {
              connTestResult = null;
              connError = '';
            }}
            placeholder="https://makermetre-worker.kullanici.workers.dev"
            autocomplete="url"
            class="w-full min-h-[44px] px-3.5 rounded-lg bg-black border border-[#1E2229] font-mono text-xs sm:text-sm text-white placeholder-[#525B6B] focus:outline-none focus:border-[#00AE42]"
          />
        </div>

        <div>
          <div class="flex items-center justify-between mb-1.5">
            <label for="settings-worker-secret" class="text-xs font-medium text-[#B4BCC8]">
              X-Proxy-Secret <span class="text-[#7C8594] font-normal">(Opsiyonel)</span>
            </label>
            <button
              type="button"
              onclick={() => (showSecret = !showSecret)}
              class="text-[11px] text-[#8C95A6] hover:text-white cursor-pointer"
            >
              {showSecret ? 'Gizle' : 'Göster'}
            </button>
          </div>
          <input
            id="settings-worker-secret"
            type={showSecret ? 'text' : 'password'}
            bind:value={editSecret}
            oninput={() => {
              connTestResult = null;
              connError = '';
            }}
            placeholder="Worker'da PROXY_SECRET yoksa boş bırakın"
            autocomplete="off"
            class="w-full min-h-[44px] px-3.5 rounded-lg bg-black border border-[#1E2229] font-mono text-xs sm:text-sm text-white placeholder-[#525B6B] focus:outline-none focus:border-[#00AE42]"
          />
        </div>
      </div>

      {#if connError}
        <div class="p-3 rounded-lg border border-red-500/40 bg-red-500/10 text-xs text-red-200">
          {connError}
        </div>
      {/if}

      {#if savedToast}
        <div class="p-3 rounded-lg border border-[#00AE42]/50 bg-[#00AE42]/10 text-xs text-[#D5F7E1]">
          {savedToast}
        </div>
      {/if}

      {#if connTestResult}
        <div
          class="p-3.5 rounded-lg border text-xs space-y-1.5 {connTestResult.ok
            ? 'border-[#00AE42]/50 bg-[#00AE42]/10 text-[#D5F7E1]'
            : 'border-red-500/40 bg-red-500/10 text-red-200'}"
        >
          <div class="font-semibold">{connTestResult.message}</div>
          <div class="flex flex-wrap items-center gap-2 text-[11px] font-mono opacity-90">
            <span>Worker: {connTestResult.reachable ? 'Erişilebilir' : 'Erişilemedi'}</span>
            <span aria-hidden="true">·</span>
            <span>
              Şifre: {connTestResult.authProtected
                ? connTestResult.authValid
                  ? 'Doğru (Korumalı)'
                  : 'Yanlış veya Eksik'
                : connTestResult.reachable
                  ? 'Koruma Kapalı'
                  : 'Kontrol Edilemedi'}
            </span>
            {#if connTestResult.status > 0}
              <span aria-hidden="true">·</span>
              <span>HTTP {connTestResult.status} ({connTestResult.latencyMs} ms)</span>
            {/if}
          </div>
        </div>
      {/if}

      <div class="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onclick={handleTestConnection}
          disabled={testingConn || !editUrl.trim()}
          class="min-h-[42px] px-4 rounded-lg border border-[#00AE42]/60 bg-[#00AE42]/10 hover:bg-[#00AE42]/20 disabled:opacity-40 text-[#00AE42] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Icon name="refresh" size={14} />
          <span>{testingConn ? 'Test Ediliyor...' : 'Bağlantıyı Test Et'}</span>
        </button>

        <button
          type="submit"
          disabled={!editUrl.trim()}
          class="min-h-[42px] px-5 rounded-lg bg-[#00AE42] hover:bg-[#00C24A] disabled:opacity-40 text-black text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer"
        >
          Ayarları Kaydet
        </button>
      </div>
    </form>
  </section>

  <!-- Settings Backup: Export / Import JSON & Reset -->
  <section class="rounded-xl border border-[#1E2229] bg-[#0A0B0D] p-5 space-y-4">
    <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
      <div class="space-y-1">
        <h2 class="font-display text-base font-semibold text-white">
          Ayarları Yedekle ve Geri Yükle (JSON)
        </h2>
        <p class="text-xs text-[#8C95A6] leading-relaxed">
          Filament fiyatları, elektrik/yazıcı değerleri, kâr marjı, favoriler ve sepetiniz tarayıcıda otomatik saklanır. Başka bir cihaza taşımak için JSON olarak dışa veya içe aktarabilirsiniz.
        </p>
        <p class="text-[11px] text-[#7C8594] font-mono tabular-nums">
          Kayıtlı veri: {profilesCount} makara · {favoritesCount} favori · {basketCount} sepet öğesi · Worker URL ve X-Proxy-Secret dahil (yedek dosyasını gizli tutun)
        </p>
      </div>
    </div>

    <input
      bind:this={backupFileInput}
      type="file"
      accept=".json,application/json"
      onchange={handleBackupFilePicked}
      class="hidden"
    />

    {#if backupMsg}
      <div
        class="p-3 rounded-lg border text-xs {backupIsError
          ? 'border-red-500/40 bg-red-500/10 text-red-200'
          : 'border-[#00AE42]/50 bg-[#00AE42]/10 text-[#D5F7E1]'}"
      >
        {backupMsg}
      </div>
    {/if}

    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onclick={triggerBackupExport}
          class="min-h-[42px] px-4 rounded-lg bg-[#00AE42] hover:bg-[#00C24A] text-black text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Icon name="download" size={15} />
          <span>Ayarları Dışa Aktar (.json)</span>
        </button>

        <button
          type="button"
          disabled={importingBackup}
          onclick={() => backupFileInput?.click()}
          class="min-h-[42px] px-4 rounded-lg border border-[#1E2229] bg-black hover:border-[#00AE42] disabled:opacity-50 text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Icon name="upload" size={15} />
          <span>{importingBackup ? 'İçe Aktarılıyor...' : 'Yedek İçe Aktar (.json)'}</span>
        </button>
      </div>

      <div class="flex items-center gap-2">
        {#if confirmReset}
          <span class="text-xs text-[#8C95A6]">Emin misiniz?</span>
          <button
            type="button"
            disabled={resetting}
            onclick={handleConfirmReset}
            class="min-h-[38px] px-3 rounded-lg border border-red-500/50 bg-red-500/15 hover:bg-red-500/25 text-red-200 text-xs font-semibold cursor-pointer"
          >
            {resetting ? 'Sıfırlanıyor...' : 'Evet, Sıfırla'}
          </button>
          <button
            type="button"
            onclick={() => (confirmReset = false)}
            class="min-h-[38px] px-3 rounded-lg border border-[#1E2229] text-xs text-[#8C95A6] hover:text-white cursor-pointer"
          >
            Vazgeç
          </button>
        {:else}
          <button
            type="button"
            onclick={() => (confirmReset = true)}
            class="min-h-[38px] px-3 rounded-lg border border-[#1E2229] hover:border-red-500/40 text-xs text-[#8C95A6] hover:text-red-300 cursor-pointer"
          >
            Varsayılanlara Sıfırla
          </button>
        {/if}
      </div>
    </div>
  </section>

  <!-- Live REST API Tester -->
  <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
    <!-- Left: Endpoint Selector List -->
    <div class="lg:col-span-5 space-y-2">
      {#each endpoints as ep (ep.id)}
        <button
          type="button"
          onclick={() => selectEndpoint(ep)}
          class="w-full p-4 rounded-xl border text-left transition-colors cursor-pointer {selectedId === ep.id
            ? 'border-[#00AE42] bg-[#0A0B0D]'
            : 'border-[#1E2229] bg-[#0A0B0D]/60 hover:border-[#2B313B]'}"
        >
          <div class="flex items-center gap-2 font-mono text-xs">
            <span class="font-bold {ep.method === 'POST' ? 'text-amber-400' : 'text-[#00AE42]'}">
              {ep.method}
            </span>
            <span class="text-white truncate">{ep.path}</span>
          </div>
          <div class="text-sm font-medium text-white mt-1.5">{ep.title}</div>
          <p class="text-xs text-[#7C8594] mt-1 line-clamp-2 leading-relaxed">
            {ep.description}
          </p>
        </button>
      {/each}
    </div>

    <!-- Right: Live Tester -->
    <div class="lg:col-span-7 rounded-xl border border-[#1E2229] bg-[#0A0B0D] p-5 space-y-4">
      <div class="space-y-1">
        <div class="flex items-center gap-2 font-mono text-xs text-[#00AE42]">
          <span class="font-bold">{selectedEndpoint.method}</span>
          <span class="text-[#7C8594]">·</span>
          <span class="text-[#B4BCC8]">{selectedEndpoint.path}</span>
          {#if isRemoteWorker && proxySecret}
            <span class="text-[#7C8594]">·</span>
            <span class="text-[#8C95A6]">X-Proxy-Secret otomatik eklenir</span>
          {/if}
        </div>
        <h2 class="font-display text-lg font-semibold text-white">{selectedEndpoint.title}</h2>
        <p class="text-xs text-[#8C95A6] leading-relaxed">{selectedEndpoint.description}</p>
      </div>

      <!-- Editable Path + Run Button -->
      <div class="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          bind:value={customPath}
          aria-label="API uç noktası adresi"
          class="flex-1 min-h-[44px] px-3 rounded-lg bg-black border border-[#1E2229] font-mono text-xs text-white focus:outline-none focus:border-[#00AE42]"
        />
        <button
          type="button"
          onclick={runLiveTest}
          disabled={loading}
          class="min-h-[44px] px-5 rounded-lg bg-[#00AE42] hover:bg-[#00C24A] disabled:opacity-50 text-black text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Icon name="play" size={14} filled />
          <span>{loading ? 'Gönderiliyor...' : 'Test Et'}</span>
        </button>
      </div>

      {#if selectedEndpoint.method === 'POST' || selectedEndpoint.method === 'PUT'}
        <div>
          <label for="api-body" class="block text-xs text-[#7C8594] mb-1.5">JSON İstek Gövdesi</label>
          <textarea
            id="api-body"
            rows="7"
            bind:value={customBody}
            class="w-full p-3 rounded-lg bg-black border border-[#1E2229] font-mono text-xs text-white focus:outline-none focus:border-[#00AE42]"
          ></textarea>
        </div>
      {/if}

      <!-- Copyable cURL -->
      <div class="rounded-lg border border-[#1E2229] bg-black p-3 space-y-2">
        <div class="flex items-center justify-between">
          <span class="text-[11px] font-medium text-[#7C8594]">cURL Örneği</span>
          <button
            type="button"
            onclick={() => copyText(buildCurl(selectedEndpoint, customPath, customBody), 'curl')}
            class="text-xs text-[#B4BCC8] hover:text-[#00AE42] inline-flex items-center gap-1 cursor-pointer"
          >
            <Icon name={copiedId === 'curl' ? 'check' : 'copy'} size={13} />
            <span>{copiedId === 'curl' ? 'Kopyalandı' : 'Kopyala'}</span>
          </button>
        </div>
        <pre class="overflow-x-auto font-mono text-[11px] text-[#B4BCC8] leading-relaxed">{buildCurl(
            selectedEndpoint,
            customPath,
            customBody
          )}</pre>
      </div>

      <!-- Live JSON Response -->
      {#if responseJson}
        <div class="rounded-lg border border-[#1E2229] bg-black overflow-hidden">
          <div class="px-3 py-2 border-b border-[#1E2229] flex items-center justify-between text-xs font-mono tabular-nums">
            <span class={responseStatus && responseStatus < 300 ? 'text-[#00AE42]' : 'text-red-400'}>
              HTTP {responseStatus} · {responseTimeMs} ms
            </span>
            <button
              type="button"
              onclick={() => copyText(responseJson, 'resp')}
              class="text-[#B4BCC8] hover:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              <Icon name={copiedId === 'resp' ? 'check' : 'copy'} size={13} />
              <span>{copiedId === 'resp' ? 'Kopyalandı' : 'JSON Kopyala'}</span>
            </button>
          </div>
          <pre class="p-3 max-h-[380px] overflow-auto font-mono text-[11px] leading-relaxed text-[#E2E8F0]">{responseJson}</pre>
        </div>
      {/if}
    </div>
  </div>
</div>
