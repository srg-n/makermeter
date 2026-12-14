<div align="center">

# MakerMetre

**Canlı MakerWorld 3D Model Keşif ve Gerçek Zamanlı 3D Baskı Maliyet Stüdyosu**

MakerWorld'deki canlı 3D modellerin gerçek filament gramajı, çok renkli AMS kırılımı, baskı süresi, elektrik tüketimi, fire/purge, yazıcı yıpranması ve satış kâr marjına göre üretim ve satış fiyatlarını anlık olarak hesaplayın.

<p>
  <a href="./README.md"><strong>English (README.md)</strong></a> · <strong>Türkçe</strong>
</p>

<p>
  <a href="https://srg-n.github.io/makermeter/">
    <img src="https://img.shields.io/badge/Canlı_Demo-GitHub_Pages-00AE42?style=for-the-badge&logo=githubpages&logoColor=white" alt="GitHub Pages Canlı Demo" />
  </a>
</p>

<p>
  <img src="https://img.shields.io/badge/Svelte-5-FF3E00?style=flat-square&logo=svelte&logoColor=white" alt="Svelte 5" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/Cloudflare_Workers-Sunucusuz-F38020?style=flat-square&logo=cloudflareworkers&logoColor=white" alt="Cloudflare Workers" />
  <img src="https://img.shields.io/badge/Node.js-22_SQLite-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js 22 SQLite" />
</p>

<p>
  <a href="#ekran-görüntüleri">Ekran Görüntüleri</a> ·
  <a href="#öne-çıkan-özellikler">Özellikler</a> ·
  <a href="#maliyet-hesaplama-formülü">Formül</a> ·
  <a href="#mimari">Mimari</a> ·
  <a href="#hızlı-kurulum">Kurulum</a> ·
  <a href="#rest-api-uç-noktaları">REST API</a>
</p>

<br />

<img src="./docs/screenshots/discover-studio.png" alt="MakerMetre Keşfet Kataloğu ve Gerçek Zamanlı Maliyet Stüdyosu AMOLED Arayüzü" width="100%" />

</div>

---

## Neden MakerMetre?

MakerWorld üzerinden 3D baskı fiyatlandırırken her modelin baskı profilini tek tek açıp gramaj bakmak, çok renkli AMS filamentlerini ayırmak, fire/purge, elektrik ve yazıcı yıpranması eklemek ciddi zaman alır.

**MakerMetre**, MakerWorld'ün canlı kataloğuna doğrudan bağlanarak modellerin gerçek gramaj ve baskı süresi verilerini çeker; sol paneldeki herhangi bir maliyet parametresini değiştirdiğiniz anda tüm modellerin üretim maliyeti ve önerilen satış fiyatını **anlık** olarak yeniden hesaplar.

Gerçek siyah **AMOLED (`#000000`)** tema ve **Bambu Yeşili (`#00AE42`)** vurgularla tasarlanan MakerMetre, ister **tamamen ücretsiz sunucusuz mimaride** (GitHub Pages + kendi Cloudflare Worker'ınız), ister **yerel/VPS tam yığın sunucu** (Express + Node.js 22 yerleşik SQLite) olarak çalışır.

> [!TIP]
> **Önyüz kurmadan hemen deneyin:** Canlı GitHub Pages uygulamasını **[srg-n.github.io/makermeter](https://srg-n.github.io/makermeter/)** üzerinden açın, depodaki [`cloudflare-worker/worker.js`](./cloudflare-worker/worker.js) dosyasını kendi ücretsiz Cloudflare hesabınızda yayınlayın ve 2 dakikadan kısa sürede bağlanın.

---

## Ekran Görüntüleri

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/model-detail.png" alt="Model Detay Çekmecesi, Baskı Profilleri, Tam Maliyet Dökümü ve Malzeme Kırılımı" />
      <p align="center"><sub><strong>Model Detayı ve Kalem Kalem Maliyet Dökümü</strong><br />Yüklü tüm baskı profilleri arasında geçiş yapın, fotoğraf galerisini gezin, filament renk/malzeme kırılımı ile fire, elektrik, yıpranma ve net kâr hesabını ayrıntılı görün.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/profiles.png" alt="Filament Makara Profilleri ve Satır İçi Fiyat Yönetimi" />
      <p align="center"><sub><strong>Filament Makara Profilleri</strong><br />PLA, PLA+, Matte/Silk PLA, PETG, ABS/ASA, TPU ve CF makaralarınızı yönetin; tablo üzerinden <code>₺/makara ⇄ ₺/gram</code> fiyatlarını anında düzenleyin ve otomatik eşleştirin.</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/basket-drawer.png" alt="Baskı Sepeti, Toplam Gramaj, Baskı Süresi ve Toplu Teklif Özeti" />
      <p align="center"><sub><strong>Baskı Sepeti ve Toplu Teklif</strong><br />Kartlar üzerinden modelleri tek tıkla sepete ekleyin/çıkarın, adet belirleyin ve toplam parça, filament gramajı, baskı süresi, üretim maliyeti ile önerilen satış fiyatını tek ekranda görün.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/worker-api.png" alt="Cloudflare Worker Ayarları, Canlı X-Proxy-Secret Testi, JSON Yedekleme ve REST API Gezgini" />
      <p align="center"><sub><strong>Worker Ayarları, JSON Yedekleme ve Canlı API Gezgini</strong><br />Worker erişilebilirliğini ve <code>X-Proxy-Secret</code> doğrulamasını gecikme süresiyle canlı test edin, ayarlarınızı JSON olarak yedekleyin/geri yükleyin ve REST API uçlarını deneyin.</sub></p>
    </td>
  </tr>
</table>

---

## Öne Çıkan Özellikler

| Alan | Özellikler |
| :--- | :--- |
| **Canlı MakerWorld Arama ve Filtreler** | Anahtar kelime ve kategori araması; Bambu Lab yazıcı (`A1`, `A1 mini`, `P1S`, `P1P`, `X1C`, `X1E`, `H2D`), nozul çapı (`0.2`–`0.8 mm`), tek/çok renkli (AMS), maksimum gramaj, maksimum süre ve maksimum maliyet filtreleri; popülerlik, indirme, en ucuz, en hafif veya en hızlı baskıya göre anlık sıralama. |
| **Gerçek Zamanlı Maliyet Stüdyosu** | Çift yönlü **`₺/kg ⇄ ₺/gram`** filament girişi, **Malzemeyi Otomatik Eşleştir** anahtarı, elektrik (`₺/kWh` ve `A1 mini 75W`, `A1/P1S 120W`, `X1C/H2D 155W` tek tık güç ön ayarları), fire/purge (`%`), saatlik yazıcı yıpranması, kâr marjı kaydırıcısı, çoklu para birimi (`₺ TRY`, `$ USD`, `€ EUR`) ve canlı `100 g · 2 sa` referans kalibrasyon özeti. |
| **Detaylı Model İnceleyici** | Modelin tüm baskı profilleri (`instances`) arasında geçiş, plaka bazlı süre/gramaj dökümü, tam fotoğraf galerisi, çok renkli filament kırılımı ve tıklanabilir `http`/`https` bağlantılar içeren çözümlenmiş açıklamalar. |
| **Baskı Sepeti ve Favoriler** | Kartlarda vurgulu sepet durumu (`✓ Sepette`), model bazlı adet artır/azalt, toplam parça/gramaj (`kg`)/süre/üretim ve satış fiyatı özeti; ayrıca güncel maliyet ayarlarınıza göre otomatik güncellenen Favoriler sekmesi. |
| **JSON Yedekleme ve Cihazlar Arası Taşıma** | Tüm maliyet ayarlarını, makara profillerini, favorileri, sepeti ve Worker ayarlarını tek `.json` dosyasıyla dışa/içe aktarma ve tek tıkla varsayılanlara sıfırlama. |
| **Cloudflare Worker ve `X-Proxy-Secret` Koruması** | Yalnızca tarayıcı `localStorage` alanında yerel saklama, canlı **Bağlantıyı Test Et** tanılama raporu (erişilebilirlik, şifre durumu, HTTP kodu, `ms` gecikme), Worker tarafında sabit süreli şifre doğrulaması, uzak adreslerde `https://` zorunluluğu ve izinli alan adlarına kısıtlı görsel proxy. |
| **Dahili Canlı REST API Gezgini** | `Worker & API` sekmesinden tüm `/api/v1/*` uçlarını `X-Proxy-Secret` başlığı otomatik eklenerek canlı test etme, biçimlendirilmiş JSON yanıt inceleme ve hazır `cURL` kopyalama. |

---

## Maliyet Hesaplama Formülü

Tüm model kartları, detay çekmecesi ve sepet toplamları [`src/lib/costEngine.ts`](./src/lib/costEngine.ts) motoru üzerinden şeffaf biçimde hesaplanır:

```text
Temel Filament Maliyeti = Σ (filamentGramajı × eşleşenMakaraGramFiyatı)
Fire / Purge Maliyeti   = Temel Filament Maliyeti × (fireYüzdesi / 100)
Elektrik Maliyeti       = (baskıSüresiSn / 3600) × (yazıcıGücüW / 1000) × kWhFiyatı
Makine Yıpranma Payı    = (baskıSüresiSn / 3600) × saatlikYıpranmaTL

Toplam Üretim Maliyeti  = Temel Filament + Fire + Elektrik + Makine Yıpranması
Önerilen Satış Fiyatı   = Toplam Üretim Maliyeti × (1 + kârMarjıYüzdesi / 100)
```

> [!NOTE]
> **Malzemeyi Otomatik Eşleştir nasıl çalışır?** Açıkken çok malzemeli bir modeldeki her filament yuvası (ör. PETG + PLA) kayıtlı kendi makara profiliyle hesaplanır; eşleşmeyenler aktif makarayı kullanır. Kapatıldığında ise tüm gramaj yalnızca seçili aktif makara fiyatıyla hesaplanır.

---

## Mimari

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

### Seçenek 1 — Ücretsiz Sunucusuz Kurulum (Cloudflare Worker + GitHub Pages)

Sunucu maliyeti ve bakım gerektirmez.

#### 1. Kendi Cloudflare Worker'ınızı Yayınlayın

Wrangler CLI ile:

```bash
cd cloudflare-worker
npx wrangler login
npx wrangler deploy
```

*(Alternatif olarak [`cloudflare-worker/worker.js`](./cloudflare-worker/worker.js) içeriğini **Cloudflare Dashboard → Workers & Pages → Create Worker** ekranına yapıştırıp **Deploy** edebilirsiniz.)*

#### 2. (Opsiyonel) `X-Proxy-Secret` Şifre Koruması Ekleyin

Worker'ınızı yalnızca kendi kullanımınıza kilitlemek için:

```bash
cd cloudflare-worker
npx wrangler secret put PROXY_SECRET
```

*(Veya Cloudflare panelinde **Settings → Variables and Secrets** altından `PROXY_SECRET` adıyla bir Secret ekleyin.)*

#### 3. GitHub Pages Üzerinden Bağlanın (Canlı Demo veya Kendi Fork'unuz)

- **Anında kullanım:** **[https://srg-n.github.io/makermeter/](https://srg-n.github.io/makermeter/)** adresini açın, Worker URL'nizi (ve tanımladıysanız `X-Proxy-Secret` şifrenizi) girin, **Bağlantıyı Test Et** ile doğrulayıp kaydedin.
- **Kendi GitHub Pages yayınınınız:** Bu depoyu fork'layıp **Settings → Pages → Source: GitHub Actions** seçeneğini açın. `main` dalına yapılan her push, [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) iş akışıyla otomatik derlenir (`base: './'`) ve yayınlanır.

> [!IMPORTANT]
> Worker adresiniz ve opsiyonel `X-Proxy-Secret` şifreniz yalnızca tarayıcınızın `localStorage` alanında tutulur, depoya asla yazılmaz. Dışa aktardığınız `.json` yedek dosyaları bağlantı bilgilerinizi içerdiği için bu dosyaları gizli tutun.

---

### Seçenek 2 — Yerel / VPS Tam Yığın Kurulum (Node.js 22 + Yerleşik SQLite)

**Node.js 22+** gerektirir (yerleşik `node:sqlite` modülünü kullandığı için ek C++ derleyici gerektirmez).

```bash
# 1. Depoyu klonlayın
git clone https://github.com/srg-n/makermeter.git
cd makermeter

# 2. Bağımlılıkları yükleyin
npm install

# 3. Geliştirme sunucusunu başlatın (Express API + Vite middleware, Port 3000)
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
| `GET` | `/api/v1/health` | Opsiyonel `X-Proxy-Secret` | Worker sağlık, erişilebilirlik ve şifre doğrulama durumu |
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

<details>
<summary><strong>Depo klasör yapısını görmek için tıklayın</strong></summary>

```text
.
├── .github/workflows/
│   └── deploy.yml                   # Otomatik GitHub Pages derleme ve yayınlama akışı
├── cloudflare-worker/
│   ├── worker.js                    # Sıfır dış bağımlılıklı Cloudflare Worker + X-Proxy-Secret koruması
│   └── wrangler.toml                # Wrangler CLI yapılandırması
├── docs/
│   └── screenshots/                 # README gerçek uygulama ekran görüntüleri
├── server/
│   ├── db.ts                        # Node.js 22 yerleşik SQLite kalıcılık ve TTL model önbelleği
│   └── makerworld.ts                # MakerWorld / Bambu Lab API istemcisi ve HTML çözücü
├── server.ts                        # Express API + Vite geliştirme sunucusu giriş noktası
├── src/
│   ├── components/
│   │   ├── TopBar.svelte            # Sabit 3 bölgeli üst çubuk ve mobil menü
│   │   ├── CostStudio.svelte        # Maliyet parametreleri yan paneli ve hızlı JSON yedekleme
│   │   ├── ModelCard.svelte         # Canlı maliyetli model kartı ve sepet geçiş düğmesi
│   │   ├── ModelDetailDrawer.svelte # Model detay, profil karşılaştırma ve maliyet dökümü çekmecesi
│   │   ├── ProfilesView.svelte      # Filament makara profilleri yönetimi
│   │   ├── FavoritesView.svelte     # Canlı fiyatlı kayıtlı favori modeller
│   │   ├── BasketDrawer.svelte      # Baskı sepeti ve toplu teklif özeti çekmecesi
│   │   ├── ApiExplorerView.svelte   # Worker ayarları, JSON yedekleme ve canlı REST API gezgini
│   │   └── WorkerSetupModal.svelte  # İlk açılış ve düzenlenebilir Worker kurulum penceresi
│   └── lib/
│       ├── api.ts                   # Uzak Worker ve yerel Express birleşik API istemcisi
│       ├── costEngine.ts            # Ortak filament, elektrik, fire, yıpranma ve kâr motoru
│       ├── localStore.ts            # Tarayıcı localStorage kalıcılık ve yedek doğrulama katmanı
│       └── types.ts                 # Ortak TypeScript veri tipleri
├── vite.config.ts                   # Vite yapılandırması (GitHub Pages için base: './')
└── package.json
```

</details>

---

## Teknoloji Yığını

- **Önyüz:** Svelte 5 (Runes), TypeScript 5, Tailwind CSS v4, Vite 8
- **Sunucusuz Proxy:** Cloudflare Workers (sıfır dış bağımlılık)
- **Yerel Sunucu:** Express 4, Node.js 22 yerleşik `node:sqlite`
- **Yayınlama:** GitHub Actions + GitHub Pages

---

## Yasal Uyarı

MakerMetre, 3D baskı topluluğu için geliştirilmiş bağımsız ve açık kaynaklı bir araçtır; Bambu Lab veya MakerWorld ile resmi bir bağı yoktur. Tüm model görselleri, başlıkları ve baskı profilleri ilgili içerik üreticilerine aittir.
