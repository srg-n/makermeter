<div align="center">

# MakerMetre

**Live MakerWorld 3D Model Explorer & Real-Time 3D Print Cost Studio**

Calculate true 3D printing production cost and retail pricing across live MakerWorld models — with real filament gram weights, multi-color AMS breakdown, print duration, electricity, waste, printer wear, and profit margins.

<p>
  <strong>English</strong> · <a href="./README.tr.md"><strong>Türkçe (README.tr.md)</strong></a>
</p>

<p>
  <img src="https://img.shields.io/badge/Svelte-5-FF3E00?style=flat-square&logo=svelte&logoColor=white" alt="Svelte 5" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/Cloudflare_Workers-Ready-F38020?style=flat-square&logo=cloudflareworkers&logoColor=white" alt="Cloudflare Workers" />
  <img src="https://img.shields.io/badge/GitHub_Pages-Compatible-222222?style=flat-square&logo=githubpages&logoColor=white" alt="GitHub Pages" />
  <img src="https://img.shields.io/badge/Node.js-22_SQLite-00AE42?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js 22 SQLite" />
</p>

<br />

<img src="./docs/screenshots/discover-studio.jpg" alt="MakerMetre Discover & Cost Studio AMOLED Interface" width="100%" />

</div>

---

## Why MakerMetre?

When pricing 3D prints from MakerWorld, manually opening print profiles, converting filament grams, adding purge/waste, factoring in electricity, and tracking multi-color spools takes time. **MakerMetre** connects directly to MakerWorld's live catalog, hydrates real filament weights and print durations per print profile, and recalculates every model's production and retail price **instantaneously** as you adjust your numbers.

Designed with a true-black **AMOLED (`#000000`)** interface accented in **Bambu Green (`#00AE42`)**, MakerMetre runs either **100% serverless for free** (GitHub Pages + Cloudflare Worker) or as a **self-hosted full-stack app** (Express + Node.js native SQLite).

---

## Showcase

<table>
  <tr>
    <td width="50%">
      <img src="./docs/screenshots/model-detail.jpg" alt="Model Detail Drawer with Multi-Color Filament & Cost Breakdown" />
      <p align="center"><sub><strong>Model Detail &amp; Print Profiles</strong> — Multi-color AMS filament list, plate breakdown, itemized cost table, and decoded descriptions with clickable links.</sub></p>
    </td>
    <td width="50%">
      <img src="./docs/screenshots/profiles-basket.jpg" alt="Filament Spool Profiles & Print Basket Drawer" />
      <p align="center"><sub><strong>Spool Profiles &amp; Print Basket</strong> — Manage PLA/PETG/TPU/ABS spools and batch multiple models to calculate total grams, print time, and quote totals.</sub></p>
    </td>
  </tr>
  <tr>
    <td colspan="2">
      <img src="./docs/screenshots/worker-api.jpg" alt="Cloudflare Worker Settings, X-Proxy-Secret Tester & REST API Explorer" />
      <p align="center"><sub><strong>Cloudflare Worker Settings &amp; Live REST API Explorer</strong> — Configure Worker URL + optional <code>X-Proxy-Secret</code>, test connection &amp; auth live, copy ready-to-deploy Worker code, and inspect JSON/cURL responses.</sub></p>
    </td>
  </tr>
</table>

---

## Key Features

- **Live MakerWorld Search & Profile Hydration**
  Search, browse categories, filter by Bambu Lab printer (`A1`, `A1 mini`, `P1S`, `P1P`, `X1C`, `X1E`, `H2D`), nozzle size (`0.2`–`0.8 mm`), single vs. multi-color (AMS), max grams, max duration, or max cost — and sort live by popularity, cheapest cost, lightest weight, or fastest print time.
- **Real-Time Cost Studio**
  - Bi-directional **TL/kg ⇄ TL/g** filament pricing inputs
  - **Auto-Match Material** toggle: matches each model's filament type (`PLA`, `PETG`, `TPU`, `ABS`, etc.) against your saved spools, or locks all calculations to a single active spool when disabled
  - **Electricity** (`kWh` rate + average printer wattage with quick presets for A1 mini, A1/P1S, and X1C/H2D)
  - **Waste / Purge (%)**, **Hourly Printer Wear**, and **Profit Margin (%)** slider
  - **Multi-Currency Display**: Instant switching between `TRY (₺)`, `USD ($)`, and `EUR (€)` with editable exchange rates
- **Model Inspector & Multi-Profile Comparison**
  Switch between every uploaded print profile (`instances`), inspect individual plate weights & durations, view full photo galleries, and read decoded descriptions with clickable `http`/`https` links.
- **Print Basket & Favorites**
  Queue multiple models with custom quantities to compute batch filament consumption, total print duration, total production cost, and suggested retail price.
- **Cloudflare Worker + Optional `X-Proxy-Secret` Security**
  - First-run setup wizard stores your Worker URL and optional secret locally in `localStorage`
  - Dedicated **"Test Connection"** diagnostics showing Worker reachability, secret validation status (`Protected & Valid` / `Wrong or Missing` / `Unprotected`), HTTP status, and latency
  - Constant-time secret verification on the Worker, strict `https://` enforcement on remote Workers, and domain-allowlisted image proxy with magic-byte MIME detection
- **Built-in REST API Explorer**
  Test live endpoints right inside the UI with auto-attached `X-Proxy-Secret` headers and one-click `cURL` snippets.

---

## Cost Calculation Formula

MakerMetre computes every model and basket item transparently using the shared engine in `src/lib/costEngine.ts`:

```text
Base Filament Cost  = Σ (filamentWeight_g × matchedSpoolPricePerGram)
Waste / Purge Cost  = Base Filament Cost × (wastePercent / 100)
Electricity Cost    = (printSeconds / 3600) × (printerPowerWatts / 1000) × electricityPriceKwh
Machine Wear Cost   = (printSeconds / 3600) × hourlyWearTry

Production Cost     = Base Filament + Waste + Electricity + Machine Wear
Suggested Sale      = Production Cost × (1 + profitMarginPercent / 100)
```

> **Note on Auto-Match:** When *Auto-match material* is enabled, multi-material prints price each filament slot by its matching saved spool (falling back to the active spool if unmatched). When disabled, every gram is priced strictly using the currently selected active spool.

---

## Architecture (Dual Deployment Modes)

MakerMetre works seamlessly in two deployment modes — **Serverless (Free)** or **Full-Stack Self-Hosted**:

```mermaid
flowchart LR
    subgraph Client["Frontend (Svelte 5 + Tailwind v4)"]
        UI["MakerMetre SPA"]
        LS["Browser localStorage\n(Config · Spools · Favorites · Basket)"]
    end

    subgraph ModeA["Mode A — Free Serverless (GitHub Pages)"]
        CF["Cloudflare Worker\n(cloudflare-worker/worker.js)\nOptional X-Proxy-Secret Auth"]
    end

    subgraph ModeB["Mode B — Local / VPS Full-Stack"]
        EX["Express Server (server.ts)"]
        DB["Node.js Native SQLite\n(node:sqlite)"]
        EX --- DB
    end

    MW["MakerWorld / Bambu Lab API\n& Image CDN"]

    UI <--> LS
    UI -- "HTTPS + X-Proxy-Secret" --> CF
    UI -- "Same-origin /api/v1/*" --> EX
    CF --> MW
    EX --> MW
```

---

## Quick Start

### Option 1 — Free Serverless Hosting (Cloudflare Worker + GitHub Pages)

Ideal if you want zero server costs and instant global access.

#### 1. Deploy the Cloudflare Worker

Using Wrangler CLI:

```bash
cd cloudflare-worker
npx wrangler login
npx wrangler deploy
```

*(Or paste `cloudflare-worker/worker.js` directly into **Cloudflare Dashboard → Workers & Pages → Create Worker → Deploy**.)*

#### 2. (Optional) Enable `X-Proxy-Secret` Protection

Protect your Worker so only you (and your MakerMetre instance) can call it:

```bash
cd cloudflare-worker
npx wrangler secret put PROXY_SECRET
```

*(Or add `PROXY_SECRET` under **Settings → Variables and Secrets** in the Cloudflare Dashboard.)*

#### 3. Build & Host the Frontend on GitHub Pages

Vite is already configured with `base: './'` for relative asset paths:

```bash
npm install
npm run build
```

Upload the generated `dist/` folder to **GitHub Pages** (or deploy via GitHub Actions). On first open, MakerMetre will prompt for your Worker URL (and optional `X-Proxy-Secret`), test the connection, and save your settings to `localStorage`.

---

### Option 2 — Local / Self-Hosted Full-Stack (Node.js 22 + SQLite)

Requires **Node.js 22+** (uses built-in `node:sqlite`, no native C++ build tools required).

```bash
# 1. Clone the repository
git clone https://github.com/<your-username>/makermetre.git
cd makermetre

# 2. Install dependencies
npm install

# 3. Start the development server (Express + Vite middleware on port 3000)
npm run dev
```

Open **`http://localhost:3000`** in your browser and select **"Bu Sunucuyu Kullan (Yerel)"** in the initial connection modal.

For production deployment on a VPS:

```bash
npm run build
npm start
```

---

## REST API Reference

Both the Cloudflare Worker and the local Express server expose the same `/api/v1/*` contract:

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Optional `X-Proxy-Secret` | Health check & secret validation diagnostics |
| `GET` | `/api/v1/search` | Optional `X-Proxy-Secret` | Live MakerWorld search with filament gram & profile hydration |
| `GET` | `/api/v1/models/:id` | Optional `X-Proxy-Secret` | Single model details, all print profiles, plate breakdown & gallery |
| `GET` | `/api/v1/categories` | Optional `X-Proxy-Secret` | Supported MakerWorld categories, Bambu printers, nozzles & sort keys |
| `GET` | `/api/v1/image-proxy?url=...` | Header or `?secret=` | Domain-allowlisted MakerWorld image proxy with MIME detection |
| `POST` | `/api/v1/calculate` | Local server only | Programmatic print cost calculation endpoint |

Example `cURL` request against a secret-protected Cloudflare Worker:

```bash
curl "https://makermetre-worker.<your-subdomain>.workers.dev/api/v1/search?q=gridfinity&limit=4" \
  -H "X-Proxy-Secret: YOUR_SECRET"
```

---

## Project Structure

```text
.
├── cloudflare-worker/
│   ├── worker.js                 # Ready-to-deploy Cloudflare Worker proxy + X-Proxy-Secret auth
│   └── wrangler.toml             # Wrangler deployment config
├── docs/
│   └── screenshots/              # README showcase visuals
├── server/
│   ├── db.ts                     # Node.js native SQLite persistence & TTL model cache
│   └── makerworld.ts             # MakerWorld / Bambu Lab API client & HTML description decoder
├── server.ts                     # Express API + Vite dev middleware entry point
├── src/
│   ├── components/
│   │   ├── TopBar.svelte         # Sticky 3-zone header & mobile drawer
│   │   ├── CostStudio.svelte     # Persistent cost parameters sidebar
│   │   ├── ModelCard.svelte      # Model catalog card with live cost metrics
│   │   ├── ModelDetailDrawer.svelte # Slide-over model inspector & profile switcher
│   │   ├── ProfilesView.svelte   # Filament spool manager
│   │   ├── FavoritesView.svelte  # Saved favorite models
│   │   ├── BasketDrawer.svelte   # Print batch basket & quote totals
│   │   ├── ApiExplorerView.svelte # Inline Worker settings + live REST API tester
│   │   └── WorkerSetupModal.svelte # First-run & switchable Worker setup modal
│   └── lib/
│       ├── api.ts                # Unified remote Worker / local Express API client
│       ├── costEngine.ts         # Shared filament, electricity, waste, wear & margin engine
│       ├── localStore.ts         # Browser localStorage persistence layer
│       └── types.ts              # Shared TypeScript interfaces
├── vite.config.ts                # Vite build config (base: './' for GitHub Pages)
└── package.json
```

---

## Tech Stack

- **Frontend:** Svelte 5 (Runes), TypeScript, Tailwind CSS v4, Vite 8
- **Serverless Proxy:** Cloudflare Workers (zero dependencies)
- **Full-Stack Backend:** Express 4, Node.js 22 native `node:sqlite`

---

## Disclaimer

MakerMetre is an independent open-source tool created for 3D printing makers and enthusiasts. It is not affiliated with, endorsed by, or officially connected to Bambu Lab or MakerWorld. All model assets, titles, and print profiles belong to their respective creators.
