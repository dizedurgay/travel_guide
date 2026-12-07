#!/usr/bin/env bash
# OSM dünya verisini indirir, uygulamanın kullandığı yerleri (kafe, bar, tarihi yer, müze, turistik yer)
# ayıklar ve osm_places tablosuna yükler. docker-compose'daki osm-import servisi çalıştırır:
#   npm run osm:import        (tüm dünya, ~2,5 saat; ayda bir tekrarla)
#   npm run osm:test          (küçük Monaco dosyasıyla deneme; uygulamanın verisine dokunmaz)
# Yarıda kalırsa tekrar çalıştır: indirme ve tamamlanmış adımlar kaldığı yerden devam eder.
set -euo pipefail

# Gövde bir fonksiyonda: bash dosyanın tamamını çalıştırmadan önce okur, çalışırken dosya değişse de etkilenmez
main() {
DATA=/data
WORK=/data/work
MIRROR=https://ftp.fau.de/osm-planet/pbf
# Aynı dosyanın birebir kopyaları: indirme bunlardan paralel parçalarla yapılır (md5 ile doğrulanır)
MIRRORS="$MIRROR https://ftpmirror.your.org/pub/openstreetmap/pbf https://planet.openstreetmap.org/pbf"
UA="${HTTP_USER_AGENT:-TravelGuide/0.1 (open-source travel guide demo)}"
mkdir -p "$WORK"

log() { echo "[$(date +%H:%M:%S)] $*"; }
fail() { echo "HATA: $*" >&2; exit 1; }

# Dosyayı, başından itibaren kesintisiz yazılmış kısmın sonuna kadar keser (ilk boşluk, SEEK_HOLE)
trim_to_first_hole() {
  local hole
  hole=$(perl -e 'open(my $f, "<", $ARGV[0]) or die $!; print sysseek($f, 0, 4) + 0' "$1")
  if [ -n "$hole" ] && [ "$hole" -lt "$(stat -c %s "$1")" ]; then
    log "yarım dosya kesintisiz kısma kadar kısaltılıyor: $(( hole / 1024 / 1024 )) MB"
    truncate -s "$hole" "$1"
  fi
}

# Birden fazla aynadan, 64 MB'lık parçalarla paralel indirme. "docker stop" gelirse aria2'ye iletilir,
# aria2 ilerleme kaydını yazıp kapanır; sonraki çalıştırma kaldığı yerden devam eder.
fetch() {
  # shellcheck disable=SC2086
  aria2c "$@" --max-connection-per-server=4 --split=12 --min-split-size=64M \
    --max-tries=0 --retry-wait=10 --file-allocation=none --auto-file-renaming=false \
    --auto-save-interval=15 --summary-interval=300 --console-log-level=warn --download-result=hide \
    --user-agent="$UA" --dir="$DATA" --out="$NAME.part" $URLS &
  local pid=$!
  trap 'kill -TERM '"$pid"' 2>/dev/null; wait '"$pid"'; exit 143' TERM INT
  local rc=0
  wait "$pid" || rc=$?
  trap - TERM INT
  return "$rc"
}
t_start=$(date +%s)

# 0) Veritabanı hazır mı? (tablo yapısını uygulamanın migration'ları kurar)
psql "$DATABASE_URL" -tAc "SELECT 1" >/dev/null 2>&1 || fail "veritabanına bağlanılamadı (DATABASE_URL)"
ok=$(psql "$DATABASE_URL" -tAc "SELECT 1 FROM schema_migrations WHERE id = '0002_osm_places'" 2>/dev/null || true)
[ "$ok" = "1" ] || fail "osm_places tablosu yok. Önce migration'ları uygula: npm run db:migrate"

# 1) Kaynak dosya
if [ -n "${OSM_SOURCE_URL:-}" ]; then
  URL="$OSM_SOURCE_URL"
  URLS="$URL"
  NAME=$(basename "$URL")
  MD5_URL="$URL.md5"
  modified=$(curl -fsSIL -A "$UA" "$URL" | grep -i '^last-modified:' | tail -1 | cut -d' ' -f2- | tr -d '\r' || true)
  DATA_DATE=$( [ -n "$modified" ] && date -u -d "$modified" +%F || date -u +%F )
else
  # "latest" haftada bir değişir; indirme sürerken değişmesin diye tarihli dosya kullanılır.
  # Yarım kalmış bir indirme varsa (yeni hafta yayımlanmış olsa da) o tamamlanır.
  partial=$(ls "$DATA"/planet-*.osm.pbf.part 2>/dev/null | sort | tail -1 || true)
  if [ -n "$partial" ]; then
    NAME=$(basename "$partial" .part)
  else
    NAME=$(curl -fsSL -A "$UA" "$MIRROR/" | grep -oE 'planet-[0-9]{6}\.osm\.pbf' | sort -u | tail -1)
  fi
  [ -n "$NAME" ] || fail "planet dosyası bulunamadı ($MIRROR)"
  URL="$MIRROR/$NAME"
  URLS=$(for m in $MIRRORS; do printf '%s/%s ' "$m" "$NAME"; done)
  MD5_URL="$URL.md5"
  d=${NAME#planet-}; d=${d%%.*}
  DATA_DATE="20${d:0:2}-${d:2:2}-${d:4:2}"
  # Önceki içe aktarmalardan kalan başka tarihli dosyalar yer kaplamasın
  # (yarım indirme ve aria2'nin ilerleme kaydı korunur)
  find "$DATA" -maxdepth 1 -name 'planet-*.osm.pbf*' ! -name "$NAME" ! -name "$NAME.part" ! -name "$NAME.part.aria2" -delete
fi
SRC="$DATA/$NAME"
log "kaynak: $URL (veri tarihi $DATA_DATE)"

# 2) İndirme (kaldığı yerden devam eder) + md5 doğrulama
if [ ! -f "$SRC" ]; then
  total=$(curl -fsSIL -A "$UA" "$URL" | grep -i '^content-length:' | tail -1 | tr -dc '0-9')
  have=$(stat -c %s "$SRC.part" 2>/dev/null || echo 0)
  # aria2 parçaları dosyanın farklı yerlerine yazar: kontrol dosyası (.aria2) duruyorsa indirme bitmemiştir
  if [ -z "$total" ] || [ "$have" != "$total" ] || [ -f "$SRC.part.aria2" ]; then
    got=$(du -sm "$SRC.part" 2>/dev/null | cut -f1 || echo 0) # gerçekten inen (dosya seyrek olabilir)
    log "indiriliyor: $(( ${total:-0} / 1024 / 1024 )) MB (inmiş: ${got:-0} MB)"
    if [ -f "$SRC.part.aria2" ]; then
      # İlerleme kaydı var: yalnızca ona güvenilir (--continue yok; kayıt okunamazsa aria2 hata verir)
      fetch || {
        log "ilerleme kaydı kullanılamadı; dosyanın kesintisiz baş kısmı korunup yeniden deneniyor"
        rm -f "$SRC.part.aria2"
        trim_to_first_hole "$SRC.part"
        fetch --continue=true
      }
    else
      # Kayıt yok: aria2 dosyanın boyutunu "inmiş" sayar; seyrek dosyada bu yanlış olur, önce boşluğa kadar kes
      [ -f "$SRC.part" ] && trim_to_first_hole "$SRC.part"
      fetch --continue=true
    fi
  fi
  expected=$(curl -fsSL -A "$UA" "$MD5_URL" 2>/dev/null | cut -d' ' -f1 || true)
  if [ -n "$expected" ]; then
    log "md5 doğrulanıyor"
    actual=$(md5sum "$SRC.part" | cut -d' ' -f1)
    if [ "$actual" != "$expected" ]; then
      rm -f "$SRC.part"
      fail "md5 tutmadı (dosya bozuk ya da indirme sırasında değişti); tekrar çalıştır"
    fi
  fi
  mv "$SRC.part" "$SRC"
fi

# 3) Ayıklama: yalnızca gereken etiketler (+ yolların/ilişkilerin geometrisi için düğümler)
if [ ! -f "$WORK/filtered.$NAME" ]; then
  log "ayıklanıyor (tüm dünyada ~1 saat)"
  rm -f "$WORK"/filtered.*
  osmium tags-filter -O -o "$WORK/tmp.osm.pbf" "$SRC" \
    nwr/amenity=cafe,bar,pub,biergarten nwr/historic nwr/tourism=museum,attraction
  mv "$WORK/tmp.osm.pbf" "$WORK/filtered.$NAME"
fi
if [ "${OSM_KEEP_SOURCE:-0}" != "1" ] && [ -f "$SRC" ]; then
  log "ham dosya siliniyor ($(( $(stat -c %s "$SRC") / 1024 / 1024 / 1024 )) GB)"
  rm -f "$SRC"
fi

# 4) Dışa aktarma: geometri (WKB) + tür + kimlik + etiketler, PostgreSQL COPY biçiminde
log "dışa aktarılıyor"
osmium export -O -f pg -a type,id -o "$WORK/places.pg" "$WORK/filtered.$NAME"

# 5) Yükleme ve takas
log "veritabanına yükleniyor"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -v source="$NAME" -v data_date="$DATA_DATE" -v dry_run="${OSM_DRY_RUN:-0}" -f /scripts/load.sql

rm -f "$WORK/places.pg" "$WORK"/filtered.*
log "bitti ($(( ($(date +%s) - t_start) / 60 )) dk)"
}

main "$@"
exit
