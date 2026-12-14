<script lang="ts">
  import Icon from './Icon.svelte';

  export type ActiveTab = 'discover' | 'profiles' | 'favorites' | 'api';

  interface Props {
    activeTab: ActiveTab;
    basketCount: number;
    favoritesCount: number;
    onSelectTab: (tab: ActiveTab) => void;
    onOpenBasket: () => void;
  }

  let { activeTab, basketCount, favoritesCount, onSelectTab, onOpenBasket }: Props = $props();
  let mobileMenuOpen = $state(false);

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'discover', label: 'Keşfet' },
    { id: 'profiles', label: 'Profiller' },
    { id: 'favorites', label: 'Favoriler' },
    { id: 'api', label: 'Worker & API' },
  ];

  function pickTab(tab: ActiveTab) {
    onSelectTab(tab);
    mobileMenuOpen = false;
  }
</script>

<header class="sticky top-0 z-40 h-14 bg-black/95 backdrop-blur-md border-b border-[#1E2229]">
  <div class="h-full max-w-[1680px] mx-auto px-4 lg:px-6 flex items-center justify-between gap-4 md:gap-8">
    <!-- Zone 1: Single-line brand wordmark -->
    <button
      type="button"
      onclick={() => pickTab('discover')}
      class="font-display text-lg font-bold tracking-tight text-white hover:text-[#00AE42] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00AE42] rounded"
    >
      Maker<span class="text-[#00AE42]">Metre</span>
    </button>

    <!-- Zone 2: 4 clean single-line navigation links (Desktop & Tablet) -->
    <nav class="hidden md:flex items-center gap-7" aria-label="Ana gezinme">
      {#each navItems as item (item.id)}
        <button
          type="button"
          onclick={() => pickTab(item.id)}
          class="relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00AE42] rounded {activeTab === item.id
            ? 'text-white'
            : 'text-[#8C95A6] hover:text-white'}"
        >
          {item.label}
          {#if item.id === 'favorites' && favoritesCount > 0}
            <span class="ml-1 font-mono text-xs tabular-nums text-[#7C8594]">({favoritesCount})</span>
          {/if}
          {#if activeTab === item.id}
            <span class="absolute left-0 right-0 -bottom-[17px] h-[2px] bg-[#00AE42]"></span>
          {/if}
        </button>
      {/each}
    </nav>

    <!-- Zone 3: Single primary action (+ mobile menu trigger) -->
    <div class="flex items-center gap-2 shrink-0">
      <button
        type="button"
        onclick={onOpenBasket}
        class="min-h-[40px] md:min-h-[36px] px-3.5 md:px-4 py-1.5 text-xs md:text-sm font-semibold rounded-lg bg-[#00AE42] hover:bg-[#00C24A] text-black transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <Icon name="shopping-bag" size={16} />
        <span>Baskı Sepeti</span>
        {#if basketCount > 0}
          <span class="font-mono text-xs tabular-nums font-bold">({basketCount})</span>
        {/if}
      </button>

      <button
        type="button"
        onclick={() => (mobileMenuOpen = !mobileMenuOpen)}
        class="md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-[#1E2229] bg-[#0A0B0D] text-[#F3F5F7] hover:border-[#2B313B] cursor-pointer"
        aria-label="Menüyü aç veya kapat"
        aria-expanded={mobileMenuOpen}
      >
        <Icon name={mobileMenuOpen ? 'x' : 'menu'} size={20} />
      </button>
    </div>
  </div>

  <!-- Mobile Navigation Drawer Panel (keeps sticky header compact <= 56px) -->
  {#if mobileMenuOpen}
    <div class="md:hidden bg-[#0A0B0D] border-b border-[#1E2229] px-4 py-3">
      <nav class="flex flex-col gap-1" aria-label="Mobil gezinme">
        {#each navItems as item (item.id)}
          <button
            type="button"
            onclick={() => pickTab(item.id)}
            class="min-h-[44px] px-3 rounded-lg text-left text-sm font-medium flex items-center justify-between transition-colors cursor-pointer {activeTab === item.id
              ? 'bg-[#111317] text-[#00AE42]'
              : 'text-[#B4BCC8] hover:bg-[#111317] hover:text-white'}"
          >
            <span>{item.label}</span>
            {#if item.id === 'favorites' && favoritesCount > 0}
              <span class="font-mono text-xs tabular-nums text-[#7C8594]">{favoritesCount}</span>
            {/if}
          </button>
        {/each}
      </nav>
    </div>
  {/if}
</header>
