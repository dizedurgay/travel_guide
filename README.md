# Travel Guide

IMDb tarzı bir gezi rehberi. Fareyle döndürülen 3D dünyada bir ülkeye tıklıyorsun, şehrini seçiyorsun (ya da aramaya ülke veya şehir adı yazıyorsun). Uygulama o şehrin **tarihi yerlerini, kafelerini ve barlarını** puanlarıyla sıralı gösteriyor. İşletmelerde açılış/kapanış saatleri ve "şu an açık mı?" bilgisi de var.

Türkçe ve İngilizce arayüz (`/tr`, `/en`). TR seçiliyken özel isimler dışında her şey Türkçedir; Türkçe Vikipedi maddesi olmayan yerlerin özetleri projedeki yerel bir modelle çevrilir.

Hesap açan kullanıcı:

- ülke ve şehirleri **Gittim / Gitmek istiyorum** diye işaretler; dünyada gittiği ülkeler yeşil, gitmek istedikleri turuncu görünür (şehir işareti ülkesini de boyar, "Gittim" önceliklidir). Liste ve istatistikler "Gezi haritam" sayfasındadır.
- yer sayfalarındaki **Plana ekle** ile birden fazla gezi planı oluşturur; planda her durağa tarih, saat, süre ve not verir. Plan, o saatte kapalı olan ya da başka durakla çakışan yerleri uyarır.

## Kurulum

Gerekenler: Node.js 20+, [Docker Desktop](https://www.docker.com/products/docker-desktop/).

```bash
npm install
npm run build:flags         # bayrak SVG'lerini public/flags altına kopyalar
npm run db:up               # Docker Desktop açıkken: PostgreSQL + PostGIS konteynerini başlatır
npm run dev                 # http://localhost:3000
```

Hız için önerilir (bir kez, sonra ayda bir):

```bash
npm run osm:import          # dünyanın OSM verisini yerel veritabanına alır (96 GB indirme + ~1 saat işleme, arka planda çalışabilir)
```

İsteğe bağlı:

```bash
npm run db:migrate-sqlite   # eski data/travel.db'deki önbellek ve oyları Postgres'e bir kez taşır
npm run model:download      # çeviri modelini önceden indirir (~870 MB, data/models); yapılmazsa ilk çeviride iner
```

### Veritabanı (Docker)

- Docker Desktop yalnızca konteynerleri çalıştıran programdır; veritabanı onun içindeki PostgreSQL + PostGIS konteyneridir: `travel-guide-db`, imaj `postgis/postgis:17-3.5`, port `5432` (yalnızca bu bilgisayardan erişilir).
- Veri, **`travel_guide_pgdata`** adlı Docker volume'unda durur. Konteyner durdurulsa, silinse ya da `docker compose down` yapılsa bile kullanıcılar, işaretler, planlar ve önbellek kaybolmaz. Volume'u silen tek komut `docker compose down -v`'dir; onu kullanma.
- `npm run db:down` konteyneri durdurur, `npm run db:logs` günlüğü gösterir.
- Kullanıcı adı, şifre, port: `.env` dosyasında `POSTGRES_*` ve `DATABASE_URL` (bkz. `.env.example`).
- Yedek: `npm run db:backup` → `backups/travel_guide-YYYYMMDD-HHMM.dump`. Geri yükleme: `npm run db:restore -- backups/<dosya>.dump`. Yalnızca Docker gerekir. OSM verisi yedeğe girmez (yeniden üretilebilir, ~0,5 GB).
- Uygulama, süresi dolmuş oturumları ve 90 günden eski önbellek kayıtlarını günde bir kendiliğinden siler.

Docker kapalıyken sayfalar açılır, ancak veritabanı gerektiren her şey hata verir. Sunucu günlüğünde "Veritabanına bağlanılamadı … Docker Desktop açık mı?" yazar; `/api/health` 503 döner.

### Şema değişiklikleri (migration'lar)

Tablolar [src/db/migrations](src/db/migrations) altındaki numaralı dosyalarla kurulur. Uygulama açılırken bekleyen migration'lar sırayla, her biri kendi transaction'ında uygulanır; birden fazla sunucu aynı anda açılsa da çakışmaz (advisory lock). Yayına alırken yeni sürümü başlatmadan önce `npm run db:migrate` da çalıştırılabilir.

Kurallar:

- Şemayı değiştirmek için yeni bir dosya ekle (`0003_…ts`) ve [index.ts](src/db/migrations/index.ts)'deki listeye yaz. Ayrıca `src/db/schema.ts`'i güncelle.
- **Uygulanmış bir migration'ı asla değiştirme.** Uygulama bunu checksum'dan anlar ve açılmaz.
- Yayındaki veriyi koruyacak biçimde yaz: yeni sütunlara `DEFAULT` ver, bir şeyi silmeden önce veriyi taşı.

## Hızlı yerel veri (OSM)

Ortak Overpass sunucuları çoğu zaman dolu ya da bozuk; çalışan tek sunucu bir şehir sorgusunu ~40 sn'de yanıtlıyor. Bu yüzden uygulamanın kullandığı yerler (kafe, bar, pub, tarihi yer, müze, turistik yer) yerel veritabanına alınır. Şehir listeleri ve yer sayfaları buradan milisaniyeler içinde gelir.

```bash
npm run osm:import
```

Ne yapar (tamamen Docker içinde, [scripts/osm/import.sh](scripts/osm/import.sh)):

1. En yeni dünya dosyasını (`planet-YYMMDD.osm.pbf`, ~96 GB) birden fazla aynadan paralel indirir ve md5 ile doğrular. Yarıda kalırsa komutu tekrar çalıştır; kaldığı yerden devam eder.
2. `osmium` ile yalnızca gereken yerleri ayıklar ve ham dosyayı siler (`OSM_KEEP_SOURCE=1` verilirse silmez).
3. Sonucu `osm_places` tablosuna yükler (Kasım 2026 verisiyle 1,66 milyon yer: 583 bin kafe, 410 bin bar, 668 bin tarihi yer; indeksleriyle ~0,5 GB). Yükleme bitene kadar uygulama eski veriyle çalışmaya devam eder; yeni veri tek adımda devreye girer.

- Süre (Aralık 2026, 8 çekirdek / 24 GB RAM): indirme ayna sunucularının hızına bağlı (saniyede 2,5–16 MB, yani 2–10 saat). Sonrası ~55 dk: md5 6 dk, ayıklama 44 dk, yükleme 3 dk. Geçici disk ihtiyacı ~100 GB (`travel_guide_osm` volume'u), kalıcı ~0,5 GB.
- Ölçülen hız (önbellekte olmayan 10 şehir × 3 kategori): kafe ve bar listeleri çoğunlukla 15–100 ms, en geç ~3,5 sn. Wiki puanı toplanan ilk açılışlar en fazla ~4 sn sürüyor, ikinci açılışlar çoğunlukla 15–150 ms. Şehir sayfası 0,06–1,1 sn, yer sayfası 0,03–1,2 sn.
- **Bilgisayar uykuya geçerse işlem durur.** Windows'ta içe aktarma sürerken ikinci bir terminalde `npm run keep-awake` çalıştır: güç ayarlarını değiştirmeden, yalnızca içe aktarma sürdükçe uykuyu engeller. Uyku olsa da komutu tekrar çalıştırmak yeter; indirme kaldığı yerden devam eder.
- İçe aktarma yapılmamışsa ya da sürerken uygulama eskisi gibi Overpass'la çalışır. Bitince şehir sayfasının altında "OpenStreetMap verisi: <tarih>" yazar.
- Güncel kalması için ayda bir tekrar çalıştır (açılış saatleri, yeni kafeler).
- `npm run osm:test` küçük Monaco dosyasıyla hattı dener; uygulamanın verisine dokunmaz.
- Yerel veri varken `npm run warm` gerekmez.

`data/cities.json` ve `public/data/countries.geojson` depoda hazır gelir. Bunları yeniden üretmek için:

```bash
mkdir data-raw && cd data-raw
curl -LO https://download.geonames.org/export/dump/cities15000.zip && unzip cities15000.zip
curl -L -o countries.geojson https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson
cd .. && npm run build:data
npm run build:city-names    # şehirlerin Türkçe adları (Wikidata) → data/city-names-tr.json
```

## Veri kaynakları

| Ne                                                      | Kaynak                                                                  | Not                                            |
| ------------------------------------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------- |
| Yerler, adres, telefon, web sitesi, **açılış saatleri** | OpenStreetMap: dünya dosyası (`npm run osm:import`), yoksa Overpass API | Ücretsiz, anahtar gerekmez                     |
| Şehir listesi ve saat dilimleri                         | GeoNames `cities15000`                                                  | Nüfusu 15 binin üzerindeki ~32 bin şehir       |
| Küçük yerleşimler için arama                            | Nominatim (OSM)                                                         | Yerel listede bulunamayan yerler için          |
| **Wiki Skoru**, fotoğraf, özet                          | Wikipedia + Wikidata                                                    |                                                |
| Şehirlerin Türkçe adları                                | Wikidata (GeoNames kimliği, P1566)                                      | `npm run build:city-names` ile bir kez çekilir |
| **Kullanıcı Puanı**, hesaplar, işaretler, planlar       | Bu sitenin kendi veritabanı (PostgreSQL)                                |                                                |
| Özet çevirisi                                           | NLLB-200 (Meta), `Xenova/nllb-200-distilled-600M`                       | Yerelde çalışır, dış servise gitmez            |
| Ülke sınırları                                          | Natural Earth 1:110m                                                    |                                                |

## Puanlar

- **Wiki Skoru (0–10):** Wikipedia'daki son 60 günlük sayfa görüntülenmesi (%70) ve maddenin kaç dilde olduğu (%30), ikisi de logaritmik ölçekte. Wikidata kaydında koordinat yoksa (ör. OSM'de bir türbeye padişahın kendi kaydı bağlanmışsa) skor verilmez.
- **Kullanıcı Puanı (1–10):** Ziyaretçilerin oylarının ortalaması. Hesap gerekmez: girişsiz oylar cihaz başına bir tanedir (httpOnly çerez), girişliyken oy hesaba bağlanır. Tekrar oy verilirse eski oy güncellenir.
- **Gezi Puanı (Travel Score):** Sıralamada kullanılır. IMDb'nin Bayes formülü: `B = v/(v+m)·R + m/(v+m)·C`. Burada `m = 5`, `C` ise yerin Wiki skoru ya da kategori ortalamasıdır. Az oyda Wiki skoru, çok oyda kullanıcı puanı belirleyici olur.

Sabitler [src/lib/scoring.ts](src/lib/scoring.ts) içinde.

## Yapı

```
src/app/[locale]/                 sayfalar: dünya, şehir, yer, login/register, account, plans
src/app/api/                      cities, search, geocode, places, place, ratings,
                                  auth/*, me/places, trips/**, translate/summary
src/lib/auth.ts, password.ts      oturum (httpOnly çerez, DB'de token hash'i), scrypt şifre
src/lib/user-places.ts            gittim / gitmek istiyorum işaretleri
src/lib/travel-map.ts             işaretlerden ülke renkleri ve istatistik
src/lib/trips.ts                  gezi planları; hours.ts → checkVisit (o saatte açık mı)
src/lib/translate.ts              yerel çeviri (worker: scripts/translate-worker.mjs)
src/components/GlobeView.tsx      3D dünya (react-globe.gl)
src/components/MobileExplorer.tsx telefonda 3D dünya yerine ülke listesi
public/sw.js                      service worker (çevrimdışı sayfalar); src/lib/manifest.ts, install.ts
src/lib/osm-local.ts              yerel OSM verisinden şehir listesi ve yer (osm_places)
src/lib/osm-elements.ts           OSM öğesi → yer çevirisi, ilk 150'yi seçme (yerel ve Overpass ortak)
src/lib/overpass.ts               yedek: Overpass sorguları, sağlık kaydına göre sunucu seçimi
scripts/osm/                      içe aktarma hattı (import.sh, load.sql); docker/osm-tools araç imajı
src/lib/jobs.ts                   şehir verisini arka planda toplayan işler
src/lib/countries.ts              ülke listesi ve araması
src/lib/wiki.ts                   Wikidata/Wikipedia toplu sorgular
src/lib/hours.ts                  opening_hours yorumlama, şehrin saat dilimine göre
src/lib/scoring.ts                puan formülleri
src/db/                           PostgreSQL bağlantısı, şema, migration'lar (migrations/), migrate.ts
src/app/api/health                sağlık kontrolü (veritabanı, migration sürümü, OSM verisinin tarihi)
```

### Yerel veri yokken: OSM sunucuları yoğunsa ne olur?

- **Sayfa hiç beklemez.** Şehrin verisi önbellekte yoksa sayfa hemen açılır, veri arka planda toplanır ve liste hazır olunca kendiliğinden görünür. Kullanıcı başka sayfaya geçse de toplama işi devam eder.
- **Çökük sunucu atlanır.** Hata veren Overpass sunucusu 5 dakika boyunca denenmez. En son çalışan ve en hızlı yanıt veren sunucu önce denenir. Bu sağlık kaydı veritabanında tutulduğu için yeniden başlatmada kaybolmaz.
- **Yedek istek:** bir sunucu 10 saniyede yanıt vermezse sıradaki de paralel denenir, ilk gelen yanıt kullanılır.
- **Önbellek:** liste 7 gün taze sayılır. Sonrasında eski liste hemen gösterilir ve arkada tazelenir. Sunucular çökükse 60 güne kadar eski veri gösterilebilir.

Popüler şehirleri önceden hazırlamak için, uygulama çalışırken başka bir terminalde:

```bash
npm run warm -- --country TR --top 10
npm run warm -- --country FR,IT,ES --top 5 --categories historic,cafe
```

## Ortam değişkenleri (isteğe bağlı)

`.env.example` dosyasını `.env.local` adıyla kopyala, istediğin satırları doldur ve sunucuyu yeniden başlat. `.env.local` git'e girmez.

**`HTTP_USER_AGENT` nedir?** Uygulama Wikipedia'ya ve OpenStreetMap'e her istekte "ben kimim" diye bir kimlik gönderir. Bu servisler, sorun olursa sana ulaşabilmek için içinde bir iletişim bilgisi ister.

**Neden önemli:** Wikimedia'nın 2026 kurallarına göre iletişim bilgisi (e-posta ya da web adresi) olmayan istemciye **dakikada 10 istek**, iletişim bilgili olana **dakikada 200 istek** izni var. Uygulama bu sınırlara kendisi uyar (istekleri sıraya koyar, "yavaşla" yanıtında bekler). Ama iletişim bilgisi yoksa yeni bir şehrin Wiki puanlarının gelmesi bir dakikayı bulabilir. Yayında mutlaka ayarla. Örnek:

```
HTTP_USER_AGENT=TravelGuide/1.0 (https://siteadresin.com; ornek@mail.com)
```

| Değişken                                                                | Varsayılan                                                          | Açıklama                                                                                                                                                  |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `OVERPASS_URLS`                                                         | 4 ortak sunucu                                                      | Virgülle ayrılmış Overpass adresleri. Yoğun kullanımda kendi sunucunu ver.                                                                                |
| `NOMINATIM_URL`                                                         | `https://nominatim.openstreetmap.org`                               |                                                                                                                                                           |
| `HTTP_USER_AGENT`                                                       | genel bir uygulama adı                                              | Wikimedia ve OSM, iletişim bilgisi içeren bir User-Agent ister (ör. `TravelGuide/1.0 (https://siteadresin.com)`). Yayına almadan önce ayarla.             |
| `DATABASE_URL`                                                          | geliştirmede `postgres://travel:travel@localhost:5432/travel_guide` | **Üretimde zorunlu.** SSL için sonuna `?sslmode=verify-full` ekle (sağlayıcı öyle diyorsa `require`).                                                     |
| `DATABASE_POOL_MAX`                                                     | `10`                                                                | Sunucu başına en fazla veritabanı bağlantısı. Sağlayıcının bağlantı sınırına göre ayarla.                                                                 |
| `ALLOW_DEFAULT_DATABASE`                                                | —                                                                   | `1` yazılırsa üretim modunda da varsayılan yerel adres kabul edilir (yalnızca yerelde `next start` denemesi için).                                        |
| `OSM_DATABASE_URL`                                                      | Docker'daki Postgres                                                | `npm run osm:import` başka bir veritabanına (ör. yayındakine) yüklesin. Konteynerden bilgisayardaki bir veritabanına `host.docker.internal` ile ulaşılır. |
| `OSM_KEEP_SOURCE`                                                       | `0`                                                                 | `1`: 96 GB'lık ham dünya dosyası içe aktarmadan sonra silinmez.                                                                                           |
| `OSM_SOURCE_URL`                                                        | en yeni dünya dosyası                                               | Başka bir `.osm.pbf` (ör. yalnızca bir ülke, Geofabrik).                                                                                                  |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` / `POSTGRES_PORT` | `travel` / `travel` / `travel_guide` / `5432`                       | docker-compose bunları `.env`'den okur (`.env.local`'den değil)                                                                                           |
| `TRANSLATION`                                                           | açık                                                                | `off` yazılırsa yerel çeviri kapanır; Wikidata'nın kısa Türkçe tanımı ve özgün metne bağlantı gösterilir                                                  |
| `TRANSLATION_MODEL`                                                     | `Xenova/nllb-200-distilled-600M`                                    |                                                                                                                                                           |

## Telefonda uygulama (PWA)

Site yüklenebilir bir web uygulamasıdır. Telefonda "Ana ekrana ekle" ile ikonu olan, tam ekran açılan bir uygulama gibi çalışır; ayrı bir mağaza uygulaması yoktur.

- **Manifest:** `/{tr,en}/manifest.webmanifest` ([src/lib/manifest.ts](src/lib/manifest.ts)). İki dil tek uygulamadır (`id: "/"`), açılış sayfası dile göre değişir. Manifest, ikon ve Apple etiketleri [layout](src/app/[locale]/layout.tsx) içinde doğrudan `<head>`'e yazılır: Next, dinamik sayfalarda (şehir, yer) metadata'yı akışla `<body>`'ye koyuyor ve Chrome manifesti yalnızca `<head>`'de arıyor.
- **İkonlar:** `public/icons/` (192, 512, maskable 512, Apple 180). Logo değişirse `node scripts/make-icons.mjs` ile yeniden üretilir.
- **Service worker:** elle yazılmış [public/sw.js](public/sw.js), ek paket yok; yalnızca üretim derlemesinde kaydolur (`npm run dev`'de kaydolmaz, eski kaydı siler).

  | İstek | Ne olur |
  |---|---|
  | `/api/*`, POST/PUT/DELETE (giriş, oy, plan) | hiç önbelleğe alınmaz |
  | `/_next/static/*` (adı hash'li) | önce önbellek |
  | bayraklar, ikonlar, `/data`, dokular | önbellekten gösterilir, arkada tazelenir |
  | ana sayfa, şehir ve yer sayfaları | önce ağ (4 sn); olmazsa önbellekteki kopya; o da yoksa çevrimdışı sayfası. Son 60 sayfa saklanır. |
  | hesap, planlar, giriş | önce ağ, saklanmaz; çevrimdışıysa çevrimdışı sayfası |

  Çevrimdışı sayfası (`/{tr,en}/offline`) önbellekteki şehir ve yer sayfalarını listeler. Kurulumda önceden alınan dosyaların listesi değişirse `PRECACHE_VERSION` bir artırılır; eski önbellekler yeni sürüm etkinleşince silinir.
- **Hafif görünüm:** telefonda (768 px altı) 3D dünya yerine aranabilir ülke listesi açılır; three.js, dokular ve ülke poligonları hiç indirilmez. Liste sayfanın HTML'inde gelir, çevrimdışı da açılır. "3D dünyayı göster" seçimi cihazda hatırlanır.
- **"Ana ekrana ekle" önerisi:** Chrome, Edge ve Android'de alt bildirim tarayıcının yükleme penceresini açar; iPhone ve iPad'de Paylaş menüsü talimatı gösterilir. "Şimdi değil" 30 gün hatırlanır; giriş yapmış kullanıcının menüsünde "Uygulamayı yükle" maddesi de vardır.
- **Dokunmatik boyutlar:** telefonda düğme ve bağlantılar en az 44×44 px; masaüstü boyutları `md:` ile aynı kalır.

## Testler

```bash
npm test
```

> Windows notu: Vitest, proje yolu küçük harfli sürücüyle (`c:\...`) açıldığında modülleri iki kez yükleyip "Cannot read properties of undefined (reading 'config')" hatası veriyor. Terminali `C:\projects\travel_guide` (büyük `C:`) yolundan aç.

## Bilinen sınırlamalar

- OSM'deki her işletmenin `opening_hours` etiketi yok. Etiket yoksa "Saat bilgisi yok" yazar.
- Kafe ve barların çoğunun Wikipedia maddesi yok. Bunların sıralaması zamanla kullanıcı oylarıyla oluşur; o zamana kadar OSM veri zenginliğine göre sıralanırlar.
- `opening_hours` kütüphanesinde Türkiye gibi bazı ülkelerin resmi tatil takvimi yok. Bu ülkelerde `PH` (tatil) kuralları yok sayılır, haftalık saatler yine gösterilir.
- Çeviri CPU'da çalışır: uzun bir özet yaklaşık 1 dakika sürer (sunucu açıldıktan sonraki ilk çeviride model yüklemesi için +15 sn). Sayfa beklemez; çeviri hazır olunca kendiliğinden görünür ve önbelleğe yazılır.
- OSM'deki serbest metinli saat notları çevrilmez; "Teknik değer" bölümünde olduğu gibi görünür.
- Şifre sıfırlama yok (e-posta gönderimi kurulu değil).
- Yerel veri yokken ortak Overpass sunucuları sık sık aşırı yüklenir. Bir şehir ilk kez açıldığında verinin gelmesi bir iki dakikayı bulabilir (sayfa yine de hemen açılır). Sonraki açılışlar önbellekten anında gelir. `npm run osm:import` bu sorunu ortadan kaldırır.
- Yerel veride, OSM'de alan değil "site" ilişkisi olarak girilmiş bazı çok binalı yerler (ör. birkaç binaya yayılan müzeler) yer almaz; osmium bu tür ilişkilerin konumunu çıkarmıyor.
- Yerel veri, içe aktarıldığı günkü haliyle kalır; ayda bir `npm run osm:import` ile tazelenir.
- Bir şehrin yeni açılan listesinde Wiki puanları ilk açılışta gecikebilir (iletişim bilgili `HTTP_USER_AGENT` ile birkaç saniye, onsuz bir dakikaya kadar); sayfa kendiliğinden güncellenir.

## Yayına alma

Gerekenler:

- **PostgreSQL 15+ ve PostGIS eklentisi.** Uyanlar: Supabase, Neon, AWS RDS, Google Cloud SQL, DigitalOcean Managed PostgreSQL ya da kendi sunucunda bu projedeki `docker-compose.yml`.
- **Depolama:** yerel OSM verisiyle ~1 GB (OSM tablosu ~0,5 GB + önbellek ve kullanıcı verisi, büyüme payıyla). ~0,5 GB'lık ücretsiz katmanlar yetmez.
- Node.js 20+ çalıştırabilen bir sunucu. Çeviri modeli için ~1,5 GB RAM; çeviri istemiyorsan `TRANSLATION=off`.

Adımlar:

1. Ortam değişkenleri: `DATABASE_URL` (SSL ile), `HTTP_USER_AGENT` (iletişim bilgili), gerekirse `DATABASE_POOL_MAX`. Varsayılan `travel/travel` şifresini yayında **kullanma**.
2. `npm ci && npm run build`, ardından `DATABASE_URL=... npm run db:migrate` (uygulama açılışta da yapar, ama hatayı yeni sürüm açılmadan görmek daha iyidir).
3. OSM verisi: bilgisayarında `OSM_DATABASE_URL=<yayındaki adres> npm run osm:import` ile doğrudan yayındaki veritabanına yükle. Ayda bir tekrarla.
4. `npm start`. Barındırma servisinin sağlık kontrolünü `/api/health` adresine bağla.
5. Düzenli yedek: sağlayıcının otomatik yedeğini aç ya da `DATABASE_URL=... npm run db:backup`.

## Lisans / atıf

Veriler: © OpenStreetMap katkıcıları (ODbL), GeoNames (CC BY 4.0), Wikipedia/Wikidata (CC BY-SA), Natural Earth (public domain). Dünya dokuları: NASA Blue Marble (three-globe örnekleri). Bayraklar: country-flag-icons (MIT).
