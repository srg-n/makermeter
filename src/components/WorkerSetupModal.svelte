<script lang="ts">
  import workerSource from '../../cloudflare-worker/worker.js?raw';
  import { testWorkerHealth, type WorkerTestResult } from '../lib/api.ts';
  import {
    LOCAL_BACKEND_SENTINEL,
    normalizeWorkerUrl,
    saveProxySecret,
    saveWorkerUrl,
  } from '../lib/localStore.ts';
  import Icon from './Icon.svelte';

  interface Props {
    open: boolean;
    currentUrl: string;
    currentSecret: string;
    canDismiss: boolean;
    onConnected: (savedUrl: string, savedSecret: string) => void;
    onClose?: () => void;
  }

  let { open, currentUrl, currentSecret, canDismiss, onConnected, onClose }: Props = $props();

  let inputUrl = $state('');
  let inputSecret = $state('');
  let showSecret = $state(false);
  let testing = $state(false);
  let testingLocal = $state(false);
  let errorMsg = $state('');
  let testResult = $state<WorkerTestResult | null>(null);
  let showWorkerCode = $state(false);
  let copiedCode = $state(false);

  $effect(() => {
    if (open) {
      inputUrl = currentUrl && currentUrl !== LOCAL_BACKEND_SENTINEL ? currentUrl : '';
      inputSecret = currentSecret || '';
      showSecret = false;
      errorMsg = '';
      testResult = null;
    }
  });

  async function runConnectionTest(): Promise<WorkerTestResult | null> {
    errorMsg = '';
    testResult = null;
    if (!inputUrl.trim()) {
      errorMsg =
        'Lütfen Cloudflare Worker adresinizi girin (ör. https://makermetre-worker.kullanici.workers.dev).';
      return null;
    }

    testing = true;
    try {
      const result = await testWorkerHealth(inputUrl, inputSecret);
      testResult = result;
      return result;
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Geçersiz Worker adresi.';
      return null;
    } finally {
      testing = false;
    }
  }

  async function handleSaveAndConnect(e: SubmitEvent) {
    e.preventDefault();
    const res = await runConnectionTest();
    if (!res || !res.ok) return;
    const savedUrl = saveWorkerUrl(res.normalizedUrl);
    const savedSecret = saveProxySecret(inputSecret);
    setTimeout(() => {
      onConnected(savedUrl, savedSecret);
    }, 300);
  }

  function handleSaveDirect() {
    errorMsg = '';
    try {
      const normalized = normalizeWorkerUrl(inputUrl);
      if (!normalized || normalized === LOCAL_BACKEND_SENTINEL) {
        errorMsg = 'Geçerli bir https:// Cloudflare Worker adresi girin.';
        return;
      }
      const savedUrl = saveWorkerUrl(normalized);
      const savedSecret = saveProxySecret(inputSecret);
      onConnected(savedUrl, savedSecret);
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Geçersiz Worker adresi.';
    }
  }

  async function handleUseLocalServer() {
    errorMsg = '';
    testResult = null;
    testingLocal = true;
    try {
      const res = await testWorkerHealth(LOCAL_BACKEND_SENTINEL);
      if (!res.ok) {
        errorMsg =
          'Bu alan adında yerel Node.js sunucusu algılanmadı (ör. GitHub Pages). Lütfen Cloudflare Worker URL girin.';
        return;
      }
      const savedUrl = saveWorkerUrl(LOCAL_BACKEND_SENTINEL);
      const savedSecret = saveProxySecret('');
      onConnected(savedUrl, savedSecret);
    } finally {
      testingLocal = false;
    }
  }

  async function copyWorkerScript() {
    try {
      await navigator.clipboard.writeText(workerSource);
      copiedCode = true;
      setTimeout(() => (copiedCode = false), 1600);
    } catch {
      // ignore
    }
  }
</script>

{#if open}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md overflow-y-auto"
    role="dialog"
    aria-modal="true"
    aria-label="Cloudflare Worker Ayarları"
  >
    <div class="w-full max-w-xl my-auto rounded-2xl border border-[#1E2229] bg-[#0A0B0D] overflow-hidden">
      <!-- Header -->
      <div class="px-5 sm:px-6 py-4 border-b border-[#1E2229] bg-black flex items-center justify-between gap-3">
        <div>
          <div class="font-display text-lg font-bold text-white">
            Cloudflare Worker Ayarları
          </div>
          <p class="text-xs text-[#7C8594] mt-0.5">
            Worker adresi ve opsiyonel şifre yalnızca tarayıcı <code class="font-mono text-[#B4BCC8]">localStorage</code> alanında saklanır
          </p>
        </div>
        {#if canDismiss && onClose}
          <button
            type="button"
            onclick={onClose}
            aria-label="Kapat"
            class="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[#1E2229] text-[#B4BCC8] hover:text-white cursor-pointer"
          >
            <Icon name="x" size={18} />
          </button>
        {/if}
      </div>

      <!-- Body -->
      <div class="px-5 sm:px-6 py-5 space-y-5 max-h-[82dvh] overflow-y-auto">
        <p class="text-xs sm:text-sm leading-relaxed text-[#B4BCC8]">
          MakerWorld canlı arama ve görseller için <strong>Cloudflare Worker</strong> adresinizi girin. Worker'da <code class="font-mono text-white">PROXY_SECRET</code> tanımladıysanız şifreyi de ekleyip bağlantıyı doğrulayabilirsiniz.
        </p>

        <form onsubmit={handleSaveAndConnect} class="space-y-3.5">
          <div>
            <label for="worker-url-input" class="block text-xs font-medium text-[#B4BCC8] mb-1.5">
              Cloudflare Worker URL
            </label>
            <input
              id="worker-url-input"
              type="url"
              bind:value={inputUrl}
              oninput={() => (testResult = null)}
              placeholder="https://makermetre-worker.kullanici.workers.dev"
              autocomplete="url"
              class="w-full min-h-[44px] px-3.5 rounded-xl bg-black border border-[#1E2229] font-mono text-xs sm:text-sm text-white placeholder-[#525B6B] focus:outline-none focus:border-[#00AE42]"
            />
          </div>

          <div>
            <div class="flex items-center justify-between mb-1.5">
              <label for="worker-secret-input" class="text-xs font-medium text-[#B4BCC8]">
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
              id="worker-secret-input"
              type={showSecret ? 'text' : 'password'}
              bind:value={inputSecret}
              oninput={() => (testResult = null)}
              placeholder="Worker'da PROXY_SECRET tanımlı değilse boş bırakın"
              autocomplete="off"
              class="w-full min-h-[44px] px-3.5 rounded-xl bg-black border border-[#1E2229] font-mono text-xs sm:text-sm text-white placeholder-[#525B6B] focus:outline-none focus:border-[#00AE42]"
            />
          </div>

          <!-- Validation / Diagnostic Test Output -->
          {#if errorMsg}
            <div class="p-3 rounded-xl border border-red-500/40 bg-red-500/10 text-xs text-red-200 leading-relaxed">
              {errorMsg}
            </div>
          {/if}

          {#if testResult}
            <div
              class="p-3.5 rounded-xl border text-xs space-y-1.5 {testResult.ok
                ? 'border-[#00AE42]/50 bg-[#00AE42]/10 text-[#D5F7E1]'
                : 'border-red-500/40 bg-red-500/10 text-red-200'}"
            >
              <div class="font-semibold">{testResult.message}</div>
              <div class="flex flex-wrap items-center gap-2 text-[11px] font-mono opacity-90">
                <span>Worker: {testResult.reachable ? 'Erişilebilir' : 'Erişilemedi'}</span>
                <span aria-hidden="true">·</span>
                <span>
                  Şifre: {testResult.authProtected
                    ? testResult.authValid
                      ? 'Doğru (Korumalı)'
                      : 'Yanlış veya Eksik'
                    : testResult.reachable
                      ? 'Koruma Kapalı'
                      : 'Kontrol Edilemedi'}
                </span>
                {#if testResult.status > 0}
                  <span aria-hidden="true">·</span>
                  <span>HTTP {testResult.status} ({testResult.latencyMs} ms)</span>
                {/if}
              </div>
            </div>
          {/if}

          <!-- Action Buttons: Standalone Test + Save & Connect -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onclick={runConnectionTest}
              disabled={testing || !inputUrl.trim()}
              class="min-h-[44px] px-4 rounded-xl border border-[#00AE42]/60 bg-[#00AE42]/10 hover:bg-[#00AE42]/20 disabled:opacity-40 text-[#00AE42] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Icon name="refresh" size={15} />
              <span>{testing ? 'Test Ediliyor...' : 'Bağlantıyı Test Et'}</span>
            </button>

            <button
              type="submit"
              disabled={testing || !inputUrl.trim()}
              class="min-h-[44px] px-4 rounded-xl bg-[#00AE42] hover:bg-[#00C24A] disabled:opacity-40 text-black text-sm font-semibold transition-colors cursor-pointer"
            >
              {testing ? 'Doğrulanıyor...' : 'Kaydet ve Bağlan'}
            </button>
          </div>

          <div class="flex justify-end">
            <button
              type="button"
              onclick={handleSaveDirect}
              disabled={!inputUrl.trim() || testing}
              class="text-xs text-[#7C8594] hover:text-white disabled:opacity-40 cursor-pointer"
            >
              Test etmeden doğrudan kaydet
            </button>
          </div>
        </form>

        <!-- Copyable Ready-to-Deploy Worker Script -->
        <div class="rounded-xl border border-[#1E2229] bg-black overflow-hidden">
          <button
            type="button"
            onclick={() => (showWorkerCode = !showWorkerCode)}
            class="w-full min-h-[44px] px-4 py-2.5 flex items-center justify-between gap-2 text-left text-xs font-medium text-white hover:bg-[#111317] transition-colors cursor-pointer"
          >
            <span>Hazır Cloudflare Worker kodu ve PROXY_SECRET kurulumu</span>
            <span class="font-mono text-[#00AE42] shrink-0">
              {showWorkerCode ? 'Gizle' : 'Kodu Göster'}
            </span>
          </button>

          {#if showWorkerCode}
            <div class="px-4 pb-4 pt-2 border-t border-[#1E2229] space-y-3">
              <ol class="text-xs text-[#8C95A6] space-y-1.5 list-decimal list-inside leading-relaxed">
                <li>
                  <span class="text-[#B4BCC8]">Cloudflare Dashboard</span> &rarr; <strong>Workers &amp; Pages</strong> &rarr; <strong>Create Worker</strong> oluşturun.
                </li>
                <li>
                  Aşağıdaki kodu yapıştırıp <strong>Deploy</strong> edin.
                </li>
                <li>
                  <em>(Opsiyonel şifre koruması)</em> Worker ayarlarında <strong>Settings &rarr; Variables and Secrets</strong> altından <code class="font-mono text-white">PROXY_SECRET</code> isimli bir Secret ekleyin.
                </li>
                <li>
                  Worker adresinizi ve belirlediyseniz şifreyi yukarıya girip <strong>Bağlantıyı Test Et</strong>'e basın.
                </li>
              </ol>

              <div class="flex items-center justify-between gap-2">
                <span class="font-mono text-[11px] text-[#7C8594]">cloudflare-worker/worker.js</span>
                <button
                  type="button"
                  onclick={copyWorkerScript}
                  class="min-h-[36px] px-3 rounded-lg border border-[#00AE42]/50 bg-[#00AE42]/12 text-[#00AE42] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Icon name={copiedCode ? 'check' : 'copy'} size={14} />
                  <span>{copiedCode ? 'Kopyalandı' : 'Worker Kodunu Kopyala'}</span>
                </button>
              </div>

              <pre class="max-h-48 overflow-auto p-3 rounded-lg border border-[#1E2229] bg-[#0A0B0D] font-mono text-[11px] text-[#B4BCC8] leading-relaxed">{workerSource}</pre>
            </div>
          {/if}
        </div>

        <!-- Secondary Local Fallback Option -->
        <div class="pt-2 border-t border-[#1E2229] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <span class="text-xs text-[#7C8594]">
            Önizleme veya kendi Node.js sunucunuzda mı çalışıyorsunuz?
          </span>
          <button
            type="button"
            onclick={handleUseLocalServer}
            disabled={testingLocal}
            class="min-h-[40px] px-3.5 rounded-lg border border-[#1E2229] bg-black hover:border-[#2B313B] text-xs font-medium text-[#B4BCC8] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            {testingLocal ? 'Kontrol ediliyor...' : 'Bu Sunucuyu Kullan (Yerel)'}
          </button>
        </div>
      </div>
    </div>
  </div>
{/if}
