<div align="center">

# MakerMetre

**Canlı MakerWorld 3D Model Keşif ve Gerçek Zamanlı 3D Baskı Maliyet Stüdyosu**

MakerWorld'deki canlı 3D modellerin gerçek filament gramajı, baskı süresi, elektrik tüketimi, fire/purge, yazıcı yıpranması ve satış kâr marjına göre üretim ve satış fiyatlarını anlık hesaplayın.

<p>
  <a href="./README.md"><strong>English (README.md)</strong></a> · <strong>Türkçe</strong>
</p>

<p>
  <img src="https://img.shields.io/badge/Svelte-5-FF3E00?style=flat-square&logo=svelte&logoColor=white" alt="Svelte 5" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/Cloudflare_Workers-Hazır-F38020?style=flat-square&logo=cloudflareworkers&logoColor=white" alt="Cloudflare Workers" />
  <img src="https://img.shields.io/badge/GitHub_Pages-Uyumlu-222222?style=flat-square&logo=githubpages&logoColor=white" alt="GitHub Pages" />
  <img src="https://img.shields.io/badge/Node.js-22_SQLite-00AE42?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js 22 SQLite" />
</p>

<br />

<img src="./docs/screenshots/discover-studio.jpg" alt="MakerMetre Keşfet ve Maliyet Stüdyosu AMOLED Arayüzü" width="100%" />

</div>

---

## Neden MakerMetre?

MakerWorld üzerinden 3D baskı fiyatlandırırken her modelin baskı profilini tek tek açıp gramaj bakmak, çok renkli AMS filamentlerini ayırmak, fire ve elektrik eklemek ciddi zaman alır. **MakerMetre**, MakerWorld'ün canlı kataloğuna bağlanarak modellerin gerçek gramaj ve baskı süresi verilerini çeker; sol paneldeki herhangi bir parametreyi değiştirdiğiniz anda tüm modellerin maliyet ve satış fiyatını **anlık** olarak yeniden hesaplar.

Gerçek siyah **AMOLED (`#000000`)** tema ve **Bambu Yeşili (`#00AE42`)** vurgularla tasarlanan MakerMetre, ister **tamamen ücretsiz sunucusuz mimaride** (GitHub Pages + Cloudflare Worker), ister **yerel/VPS tam yığın sunucu** (Express + Node.js yerleşik SQLite) olarak çalışır.

---

## Ekran Görüntüleri

<table>
  <tr>
    <td width="50%">
      <img src="./docs/screenshots/model-detail.jpg" alt="Model Detay Çekmecesi, Çok Renkli Filament ve Maliyet Dökümü" />
      <p align="center"><sub><strong>Model Detayı ve Baskı Profilleri</strong> — Çok renkli AMS filament dökümü, plaka detayları, kalem kalem maliyet tablosu ve tıklanabilir bağlantılar içeren tam açıklamalar.</sub></p>
    </td>
    <td width="50%">
      <img src="./docs/screenshots/profiles-basket.jpg" alt="Filament Makara Profilleri ve Baskı Sepeti" />
      <p align="center"><sub><strong>Makara Profilleri ve Baskı Sepeti</strong> — PLA/PETG/TPU/ABS makaralarınızı yönetin, birden fazla modeli sepete ekleyip toplu teklif ve toplam filament/süre hesabı çıkarın.</sub></p>
    </td>
  </tr>
  <tr>
    <td colspan="2">
      <img src="./docs/screenshots/worker-api.jpg" alt="Cloudflare Worker Ayarları, X-Proxy-Secret Doğrulama ve Canlı REST API Test Aracı" />
      <p align="center"><sub><strong>Cloudflare Worker Ayarları ve Canlı REST API Gezgini</strong> — Worker URL ve opsiyonel <code>X-Proxy-Secret</code> ayarlayın, bağlantıyı ve şifreyi canlı test edin, hazır Worker kodunu tek tıkla kopyalayın.</sub></p>
    </td>
  </tr>
</table>

---

## Öne Çıkan Özellikler

- **Canlı MakerWorld Arama ve Profil Hidrasyonu**
  Anahtar kelime, kategori, Bambu Lab yazıcı modeli (`A1`, `A1 mini`, `P1S`, `P1P`, `X1C`, `X1E`, `H2D`), nozul çapı (`0.2`–`0.8 mm`), tek/çok renkli (AMS), maksimum gramaj, maksimum süre ve maksimum maliyet filtreleriyle arama yapın; en ucuz, en hafif veya en hızlı baskıya göre anında sıralayın.
- **Gerçek Zamanlı Maliyet Stüdyosu**
  - Çift yönlü **₺/kg ⇄ ₺/gram** filament fiyat girişi
  - **Malzemeyi Otomatik Eşleştir** seçeneği: Açıkken modeldeki her malzeme (`PLA`, `PETG`, `TPU`, `ABS` vb.) kayıtlı kendi profil fiyatıyla hesaplanır; kapatıldığında tüm modeller yalnızca seçili aktif makara fiyatıyla hesaplanır
  - **Elektrik Maliyeti** (`₺/kWh` ve ortalama yazıcı gücü; A1 mini, A1/P1S ve X1C/H2D için tek tık Watt ön ayarları)
  - **Fire / Purge (%)**, **Saatlik Yazıcı Yıpranması (₺/sa)** ve **Satış Kâr Marjı (%)** kaydırıcısı
  - **Çoklu Para Birimi**: Düzenlenebilir döviz kurlarıyla `₺ TRY`, `$ USD` ve `€ EUR` arasında anlık geçiş
- **Detaylı Model İnceleyici ve Çoklu Profil Karşılaştırma**
  Modelin tüm yüklenmiş baskı profilleri arasında geçiş yapın, plaka bazlı gramaj/süre dökümünü inceleyin, fotoğraf galerisinde gezinin ve açıklamalardaki bağlantılara doğrudan tıklayın.
- **Baskı Sepeti ve Favoriler**
  Birden fazla modeli adet seçerek Baskı Sepeti'ne ekleyin; toplam filament gramajı, toplam baskı süresi, toplam üretim maliyeti ve önerilen satış fiyatını tek ekranda görün.
- **Cloudflare Worker + Opsiyonel `X-Proxy-Secret` Koruması**
  - İlk açılışta Worker URL ve opsiyonel `X-Proxy-Secret` şifresi sorulur ve yalnızca tarayıcının `localStorage` alanında saklanır
  - **Bağlantıyı Test Et** butonu; Worker'ın çalışıp çalışmadığını, şifrenin doğru/yanlış veya korumanın kapalı olduğunu, HTTP durumunu ve gecikmeyi (`ms`) net biçimde raporlar
  - Worker tarafında sabit süreli şifre doğrulaması, uzak adreslerde `https://` zorunluluğu ve izinli alan adlarına kısıtlı görsel proxy koruması
- **Dahili Canlı REST API Gezgini**
  `Worker & API` sekmesinden tüm uç noktaları `X-Proxy-Secret` başlığı otomatik eklenerek test edin ve hazır `cURL` komutlarını kopyalayın.

---

## Maliyet Hesaplama Formülü

Tüm modeller ve sepet kalemleri `src/lib/costEngine.ts` üzerinden şeffaf biçimde hesaplanır:

```text
Temel Filament Maliyeti = Σ (filamentGramajı × eşleşenMakaraGramFiyatı)
Fire / Purge Maliyeti   = Temel Filament Maliyeti × (fireYüzdesi / 100)
Elektrik Maliyeti       = (baskıSüresiSn / 3600) × (yazıcıGücüW / 1000) × kWhFiyatı
Makine Yıpranma Payı    = (baskıSüresiSn / 3600) × saatlikYıpranmaTL

Toplam Üretim Maliyeti  = Temel Filament + Fire + Elektrik + Makine Yıpranması
Önerilen Satış Fiyatı   = Toplam Üretim Maliyeti × (1 + kârMarjıYüzdesi / 100)
```

---

## Mimari (İki Çalışma Modu)

MakerMetre hem **ücretsiz sunucusuz (GitHub Pages + Cloudflare Worker)** hem de **yerel/VPS tam yığın (Express + SQLite)** mimariyi destekler:

```mermaid
flowchart LR
    subgraph Client["Önyüz (Svelte 5 + Tailwind v4)"]
        UI["MakerMetre SPA"]
        LS["Tarayıcı localStorage\n(Ayarlar · Makaralar · Favoriler · Sepet)"]
    end

    subgraph ModeA["Mod A — Ücretsiz Sunucusuz (GitHub Pages)"]
        CF["Cloudflare Worker\n(cloudflare-worker/worker.js)\nOpsiyonel X-Proxy-Secret"]
    end

    subgraph ModeB["Mod B — Yerel / VPS Sunucu"]
        EX["Express Sunucusu (server.ts)"]
        DB["Node.js Yerleşik SQLite\n(node:sqlite)"]
        EX --- DB
    end

    MW["MakerWorld / Bambu Lab API\nve Görsel CDN"]

    UI <--> LS
    UI -- "HTTPS + X-Proxy-Secret" --> CF
    UI -- "Aynı alan adı /api/v1/*" --> EX
    CF --> MW
    EX --> MW
```

---

## Hızlı Kurulum

### Seçenek 1 — Ücretsiz Sunucusuz Yayın (Cloudflare Worker + GitHub Pages)

Sunucu maliyeti olmadan kendi Worker'ınız ve GitHub Pages üzerinden anında kullanabilirsiniz.

#### 1. Cloudflare Worker'ı Yayınlayın

Wrangler CLI ile:

```bash
cd cloudflare-worker
npx wrangler login
npx wrangler deploy
```

*(Alternatif olarak `cloudflare-worker/worker.js` dosyasının içeriğini **Cloudflare Dashboard → Workers & Pages → Create Worker** ekranına yapıştırıp **Deploy** edebilirsiniz.)*

#### 2. (Opsiyonel) `X-Proxy-Secret` Şifre Koruması Ekleyin

Worker'ınızı yalnızca kendi erişiminize kilitlemek için:

```bash
cd cloudflare-worker
npx wrangler secret put PROXY_SECRET
```

*(Veya Cloudflare panelinde **Settings → Variables and Secrets** altından `PROXY_SECRET` adıyla bir Secret ekleyin.)*

#### 3. Önyüzü Derleyip GitHub Pages'e Yükleyin

Vite yapılandırması GitHub Pages için `base: './'` ile hazır gelir:

```bash
npm install
npm run build
```

Oluşan `dist/` klasörünü **GitHub Pages** üzerinde yayınlayın. Uygulamayı ilk açtığınızda Worker URL'nizi (ve tanımladıysanız `X-Proxy-Secret` şifrenizi) girip **Bağlantıyı Test Et** ile doğrulayabilirsiniz.

---

### Seçenek 2 — Yerel / VPS Tam Yığın Kurulum (Node.js 22 + SQLite)

**Node.js 22+** gerektirir (yerleşik `node:sqlite` modülünü kullandığı için ek derleyici gerektirmez).

```bash
# 1. Depoyu klonlayın
git clone https://github.com/<kullanici-adiniz>/makermetre.git
cd makermetre

# 2. Bağımlılıkları yükleyin
npm install

# 3. Geliştirme sunucusunu başlatın (Port 3000)
npm run dev
```

Tarayıcıda **`http://localhost:3000`** adresini açın ve ilk açılış penceresinde **"Bu Sunucuyu Kullan (Yerel)"** seçeneğine tıklayın.

Üretim ortamında çalıştırmak için:

```bash
npm run build
npm start
```

---

## REST API Uç Noktaları

Hem Cloudflare Worker hem de yerel Express sunucusu aynı `/api/v1/*` sözleşmesini sunar:

| Metot | Uç Nokta | Doğrulama | Açıklama |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Opsiyonel `X-Proxy-Secret` | Worker sağlık kontrolü ve şifre doğrulama durumu |
| `GET` | `/api/v1/search` | Opsiyonel `X-Proxy-Secret` | Canlı MakerWorld araması, gramaj ve baskı profili hidrasyonu |
| `GET` | `/api/v1/models/:id` | Opsiyonel `X-Proxy-Secret` | Tekil model detayı, tüm baskı profilleri, plaka dökümü ve galeri |
| `GET` | `/api/v1/categories` | Opsiyonel `X-Proxy-Secret` | Desteklenen MakerWorld kategorileri, yazıcılar, nozul ve sıralamalar |
| `GET` | `/api/v1/image-proxy?url=...` | Başlık veya `?secret=` | Yalnızca izinli MakerWorld görsel CDN'lerine çalışan güvenli proxy |
| `POST` | `/api/v1/calculate` | Yalnızca yerel sunucu | Programatik tam baskı maliyeti hesaplama ucu |

Şifre korumalı Cloudflare Worker için örnek `cURL` isteği:

```bash
curl "https://makermetre-worker.<alt-alan-adiniz>.workers.dev/api/v1/search?q=gridfinity&limit=4" \
  -H "X-Proxy-Secret: SIFRENIZ"
```

---

## Proje Yapısı

```text
.
├── cloudflare-worker/
│   ├── worker.js                 # Yayına hazır Cloudflare Worker + X-Proxy-Secret koruması
│   └── wrangler.toml             # Wrangler yapılandırması
├── docs/
│   └── screenshots/              # README ekran görüntüleri
├── server/
│   ├── db.ts                     # Node.js yerleşik SQLite kalıcılık ve model önbelleği
│   └── makerworld.ts             # MakerWorld / Bambu Lab API istemcisi ve açıklama çözücü
├── server.ts                     # Express API + Vite geliştirme sunucusu giriş noktası
├── src/
│   ├── components/
│   │   ├── TopBar.svelte         # Sabit 3 bölgeli üst çubuk ve mobil menü
│   │   ├── CostStudio.svelte     # Maliyet parametreleri yan paneli
│   │   ├── ModelCard.svelte      # Canlı maliyetli model kataloğu kartı
│   │   ├── ModelDetailDrawer.svelte # Model detay ve profil karşılaştırma çekmecesi
│   │   ├── ProfilesView.svelte   # Filament makara profilleri yönetimi
│   │   ├── FavoritesView.svelte  # Kaydedilmiş favori modeller
│   │   ├── BasketDrawer.svelte   # Baskı sepeti ve toplu maliyet özeti
│   │   ├── ApiExplorerView.svelte # Cloudflare Worker ayarları ve canlı REST API gezgini
│   │   └── WorkerSetupModal.svelte # İlk açılış ve düzenlenebilir Worker kurulum penceresi
│   └── lib/
│       ├── api.ts                # Uzak Worker ve yerel Express birleşik API istemcisi
│       ├── costEngine.ts         # Ortak filament, elektrik, fire, yıpranma ve kâr motoru
│       ├── localStore.ts         # Tarayıcı localStorage kalıcılık katmanı
│       └── types.ts              # Ortak TypeScript veri tipleri
├── vite.config.ts                # Vite yapılandırması (GitHub Pages için base: './')
└── package.json
```

---

## Teknoloji Yığını

- **Önyüz:** Svelte 5 (Runes), TypeScript, Tailwind CSS v4, Vite 8
- **Sunucusuz Proxy:** Cloudflare Workers (sıfır dış bağımlılık)
- **Yerel Sunucu:** Express 4, Node.js 22 yerleşik `node:sqlite`

---

## Yasal Uyarı

MakerMetre, 3D baskı topluluğu için geliştirilmiş bağımsız ve açık kaynaklı bir araçtır; Bambu Lab veya MakerWorld ile resmi bir bağı yoktur. Tüm model görselleri, başlıkları ve baskı profilleri ilgili içerik üreticilerine aittir.
