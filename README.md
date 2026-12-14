<div align="center">

# MakerMetre

**Live MakerWorld 3D Model Explorer & Real-Time 3D Print Cost Studio**

Explore live MakerWorld models and instantly calculate true 3D printing production costs and retail prices — powered by real filament gram weights, multi-color AMS breakdowns, print durations, electricity, purge/waste, printer wear, and profit margins.

<p>
  <strong>English</strong> · <a href="./README.tr.md"><strong>Türkçe (README.tr.md)</strong></a>
</p>

<p>
  <a href="https://srg-n.github.io/makermeter/">
    <img src="https://img.shields.io/badge/Live_Demo-GitHub_Pages-00AE42?style=for-the-badge&logo=githubpages&logoColor=white" alt="Live Demo on GitHub Pages" />
  </a>
</p>

<p>
  <img src="https://img.shields.io/badge/Svelte-5-FF3E00?style=flat-square&logo=svelte&logoColor=white" alt="Svelte 5" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/Cloudflare_Workers-Serverless-F38020?style=flat-square&logo=cloudflareworkers&logoColor=white" alt="Cloudflare Workers" />
  <img src="https://img.shields.io/badge/Node.js-22_SQLite-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js 22 SQLite" />
</p>

<p>
  <a href="#showcase">Showcase</a> ·
  <a href="#key-features">Features</a> ·
  <a href="#cost-calculation-formula">Cost Formula</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#rest-api-reference">REST API</a>
</p>

<br />

<img src="./docs/screenshots/discover-studio.png" alt="MakerMetre Discover Catalog and Real-Time Cost Studio AMOLED Interface" width="100%" />

</div>

---

## Why MakerMetre?

Pricing 3D prints from MakerWorld usually means opening every print profile by hand, checking multi-color AMS gram weights, estimating waste/purge, adding electricity and machine wear, and converting currencies in a spreadsheet.

**MakerMetre** connects directly to MakerWorld's live catalog, hydrates real filament weights and print durations for every print profile, and recalculates production and suggested retail prices **in real time** across the entire catalog as you tweak any cost parameter.

Designed with a true-black **AMOLED (`#000000`)** interface accented in **Bambu Green (`#00AE42`)**, MakerMetre runs either **100% serverless for free** (GitHub Pages + your own Cloudflare Worker) or as a **self-hosted full-stack app** (Express + Node.js 22 native SQLite).

> [!TIP]
> **Try it without deploying a frontend:** Open the live GitHub Pages app at **[srg-n.github.io/makermeter](https://srg-n.github.io/makermeter/)**, deploy the included [`cloudflare-worker/worker.js`](./cloudflare-worker/worker.js) to your own free Cloudflare account, and connect in under 2 minutes.

---

## Showcase

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/model-detail.png" alt="Model Detail Drawer with Print Profiles, Itemized Cost Table and Material Breakdown" />
      <p align="center"><sub><strong>Model Inspector &amp; Itemized Cost Breakdown</strong><br />Switch between all uploaded print profiles, inspect photo galleries, review per-color/material filament splits, and see exact filament, waste, electricity, wear, and profit totals.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/profiles.png" alt="Filament Spool Profiles Manager with Inline Price Editing" />
      <p align="center"><sub><strong>Filament Spool Profiles</strong><br />Manage PLA, PLA+, Matte/Silk PLA, PETG, ABS/ASA, TPU, and CF spools with inline <code>₺/spool ⇄ ₺/gram</code> editing and automatic material matching.</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/basket-drawer.png" alt="Print Basket Drawer with Batch Quantities, Total Grams, Print Time and Quote Totals" />
      <p align="center"><sub><strong>Print Basket &amp; Batch Quoting</strong><br />Toggle models in/out of the basket directly from cards, adjust quantities, and calculate combined filament grams, total print time, production cost, and suggested sale price.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/worker-api.png" alt="Cloudflare Worker Settings, Live X-Proxy-Secret Verification, JSON Backup and REST API Explorer" />
      <p align="center"><sub><strong>Worker Settings, JSON Backup &amp; Live API Explorer</strong><br />Verify Worker reachability and <code>X-Proxy-Secret</code> auth with latency diagnostics, export/import settings as JSON, copy ready-to-deploy Worker code, and test endpoints live.</sub></p>
    </td>
  </tr>
</table>

---

## Key Features

| Area | Capabilities |
| :--- | :--- |
| **Live MakerWorld Search & Filters** | Search live models, browse categories, filter by Bambu Lab printer (`A1`, `A1 mini`, `P1S`, `P1P`, `X1C`, `X1E`, `H2D`), nozzle (`0.2`–`0.8 mm`), single vs. multi-color (AMS), max grams, max print duration, or max cost — and sort live by popularity, downloads, cheapest cost, lightest weight, or fastest print. |
| **Real-Time Cost Studio** | Persistent sidebar with bi-directional **`₺/kg ⇄ ₺/g`** pricing, **Auto-Match Material** toggle, electricity (`₺/kWh` + wattage presets for `A1 mini 75W`, `A1/P1S 120W`, `X1C/H2D 155W`), waste/purge (`%`), hourly printer wear, profit margin slider, multi-currency display (`₺ TRY`, `$ USD`, `€ EUR`), and a live `100 g · 2 h` calibration footer. |
| **Model Inspector & Multi-Profile Switcher** | Compare every uploaded print profile (`instances`), inspect plate counts & durations, browse full photo galleries, view multi-color filament breakdowns, and read decoded descriptions with clickable `http`/`https` links. |
| **Print Basket & Favorites** | One-click basket toggle with highlighted in-basket cards, custom per-model quantities, batch totals for total pieces, filament grams (`kg`), print duration, production cost, and suggested retail price — plus a dedicated Favorites tab that auto-updates with your latest cost settings. |
| **JSON Backup & Portability** | Export and import all cost parameters, filament spools, favorites, basket items, and Worker settings as a single `.json` file directly from the Cost Studio sidebar or the `Worker & API` tab, with one-click reset to defaults. |
| **Cloudflare Worker & `X-Proxy-Secret` Security** | Browser-only `localStorage` persistence, live **Test Connection** diagnostics (reachability, auth status, HTTP status, latency in `ms`), constant-time secret verification on the Worker, strict `https://` enforcement on remote Workers, and domain-allowlisted image proxying. |
| **Built-in Live REST API Explorer** | Test `/api/v1/*` endpoints right inside the UI with auto-attached `X-Proxy-Secret` headers, live formatted JSON responses, and copyable `cURL` commands. |

---

## Cost Calculation Formula

Every catalog card, model detail drawer, and basket total is computed transparently by [`src/lib/costEngine.ts`](./src/lib/costEngine.ts):

```text
Base Filament Cost  = Σ (filamentWeight_g × matchedSpoolPricePerGram)
Waste / Purge Cost  = Base Filament Cost × (wastePercent / 100)
Electricity Cost    = (printSeconds / 3600) × (printerPowerWatts / 1000) × electricityPriceKwh
Machine Wear Cost   = (printSeconds / 3600) × hourlyWearTry

Production Cost     = Base Filament + Waste + Electricity + Machine Wear
Suggested Sale      = Production Cost × (1 + profitMarginPercent / 100)
```

> [!NOTE]
> **How Auto-Match Material works:** When *Auto-match material* is enabled, each filament slot in a multi-material model (e.g., PETG + PLA) is priced using its matching saved spool profile, falling back to your active spool if no match exists. When disabled, every gram is priced strictly using your currently selected active spool.

---

## Architecture

MakerMetre supports two seamless deployment modes — **Free Serverless** or **Self-Hosted Full-Stack**:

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

### Option 1 — Free Serverless Setup (Cloudflare Worker + GitHub Pages)

Zero server maintenance and zero hosting cost.

#### 1. Deploy Your Own Cloudflare Worker

Using Wrangler CLI:

```bash
cd cloudflare-worker
npx wrangler login
npx wrangler deploy
```

*(Alternatively, copy [`cloudflare-worker/worker.js`](./cloudflare-worker/worker.js) into **Cloudflare Dashboard → Workers & Pages → Create Worker → Deploy**.)*

#### 2. (Optional) Protect Your Worker with `X-Proxy-Secret`

Lock your Worker so only your MakerMetre instance can use it:

```bash
cd cloudflare-worker
npx wrangler secret put PROXY_SECRET
```

*(Or add `PROXY_SECRET` under **Settings → Variables and Secrets** in the Cloudflare Dashboard.)*

#### 3. Connect via GitHub Pages (Live Demo or Your Own Fork)

- **Instant use:** Open **[https://srg-n.github.io/makermeter/](https://srg-n.github.io/makermeter/)**, enter your Worker URL (and optional `X-Proxy-Secret`), click **Bağlantıyı Test Et**, and save.
- **Self-hosted on your own GitHub Pages:** Fork this repository and enable **Settings → Pages → Source: GitHub Actions**. Every push to `main` automatically builds (`vite build` with `base: './'`) and deploys via [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml).

> [!IMPORTANT]
> Your Worker URL and optional `X-Proxy-Secret` are stored strictly in your browser's `localStorage` and are never committed to the repository. Keep exported `.json` settings backups private, as they include your saved connection credentials.

---

### Option 2 — Local / VPS Full-Stack (Node.js 22 + Native SQLite)

Requires **Node.js 22+** (uses built-in `node:sqlite`, no native C++ build toolchain needed).

```bash
# 1. Clone the repository
git clone https://github.com/srg-n/makermeter.git
cd makermeter

# 2. Install dependencies
npm install

# 3. Start the development server (Express API + Vite middleware on port 3000)
npm run dev
```

Open **`http://localhost:3000`** in your browser and choose **"Bu Sunucuyu Kullan (Yerel)"** in the initial setup modal.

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
| `GET` | `/api/v1/health` | Optional `X-Proxy-Secret` | Health check, reachability & secret validation diagnostics |
| `GET` | `/api/v1/search` | Optional `X-Proxy-Secret` | Live MakerWorld search with filament gram & print profile hydration |
| `GET` | `/api/v1/models/:id` | Optional `X-Proxy-Secret` | Full model details, all print profiles, plate breakdown & photo gallery |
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

<details>
<summary><strong>Click to expand repository layout</strong></summary>

```text
.
├── .github/workflows/
│   └── deploy.yml                   # Automated GitHub Pages build & deployment
├── cloudflare-worker/
│   ├── worker.js                    # Zero-dependency Cloudflare Worker proxy + X-Proxy-Secret auth
│   └── wrangler.toml                # Wrangler CLI deployment config
├── docs/
│   └── screenshots/                 # Real application screenshots for READMEs
├── server/
│   ├── db.ts                        # Node.js 22 native SQLite persistence & TTL model cache
│   └── makerworld.ts                # MakerWorld / Bambu Lab API client & HTML decoder
├── server.ts                        # Express API + Vite dev middleware entry point
├── src/
│   ├── components/
│   │   ├── TopBar.svelte            # Sticky 3-zone header & mobile drawer
│   │   ├── CostStudio.svelte        # Persistent cost parameters sidebar & quick JSON backup
│   │   ├── ModelCard.svelte         # Model catalog card with live cost metrics & basket toggle
│   │   ├── ModelDetailDrawer.svelte # Slide-over model inspector, profile switcher & cost table
│   │   ├── ProfilesView.svelte      # Filament spool profiles manager
│   │   ├── FavoritesView.svelte     # Saved favorite models with live pricing
│   │   ├── BasketDrawer.svelte      # Print batch basket & quote summary drawer
│   │   ├── ApiExplorerView.svelte   # Worker settings, JSON backup/restore & live REST API tester
│   │   └── WorkerSetupModal.svelte  # First-run & switchable Worker setup wizard
│   └── lib/
│       ├── api.ts                   # Unified remote Worker / local Express API client
│       ├── costEngine.ts            # Shared filament, electricity, waste, wear & margin engine
│       ├── localStore.ts            # Browser localStorage persistence & backup validation
│       └── types.ts                 # Shared TypeScript interfaces
├── vite.config.ts                   # Vite build config (base: './' for GitHub Pages)
└── package.json
```

</details>

---

## Tech Stack

- **Frontend:** Svelte 5 (Runes), TypeScript 5, Tailwind CSS v4, Vite 8
- **Serverless Proxy:** Cloudflare Workers (zero external dependencies)
- **Self-Hosted Backend:** Express 4, Node.js 22 native `node:sqlite`
- **Deployment:** GitHub Actions + GitHub Pages

---

## Disclaimer

MakerMetre is an independent open-source tool created for 3D printing makers and enthusiasts. It is not affiliated with, endorsed by, or officially connected to Bambu Lab or MakerWorld. All model assets, titles, and print profiles belong to their respective creators.
