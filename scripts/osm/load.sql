-- osmium export (-f pg) çıktısını osm_places tablosuna yükler. import.sh çalıştırır:
--   psql -v source=... -v data_date=YYYY-MM-DD -v dry_run=0|1 -f load.sql
-- dry_run=1 (npm run osm:test): veri osm_places_new'e yüklenip incelemeye bırakılır, uygulamanın tablosuna dokunulmaz.
-- Kategori kuralları src/lib/overpass.ts → selectors() ile birebir aynıdır (tests/osm-local.test.ts denetler).
-- Uygulama yükleme boyunca eski tabloyu kullanır; takas en sonda tek transaction'da yapılır.
\set ON_ERROR_STOP on
\timing on

DROP TABLE IF EXISTS osm_raw;
CREATE UNLOGGED TABLE osm_raw (geom geometry, osm_type text, osm_id bigint, tags jsonb);
\echo '1/4 dosya okunuyor'
\copy osm_raw FROM '/data/work/places.pg'

-- Geçersiz bir alan tüm yüklemeyi durdurmasın: hata verirse ağırlık merkezi kullanılır
CREATE OR REPLACE FUNCTION pg_temp.safe_point(g geometry) RETURNS geometry LANGUAGE plpgsql AS $$
BEGIN
  RETURN ST_PointOnSurface(g);
EXCEPTION WHEN others THEN
  RETURN ST_Centroid(g);
END $$;

DROP TABLE IF EXISTS osm_places_new;
CREATE TABLE osm_places_new (LIKE osm_places INCLUDING DEFAULTS INCLUDING CONSTRAINTS);

\echo '2/4 yerler ayıklanıyor'
INSERT INTO osm_places_new (osm_type, osm_id, tags, geog, is_cafe, is_bar, is_historic)
SELECT DISTINCT ON (osm_type, osm_id)
  osm_type,
  osm_id,
  -- Yalnızca uygulamanın kullandığı etiketler tutulur
  (SELECT jsonb_object_agg(key, value) FROM jsonb_each(tags)
    WHERE key IN ('name', 'name:tr', 'name:en', 'amenity', 'historic', 'tourism', 'opening_hours',
                  'wikidata', 'wikipedia', 'website', 'phone', 'cuisine', 'brand', 'brand:wikidata',
                  'image', 'wikimedia_commons', 'heritage')
       OR key LIKE 'addr:%' OR key LIKE 'contact:%'),
  (CASE WHEN GeometryType(geom) = 'POINT' THEN geom ELSE pg_temp.safe_point(geom) END)::geography,
  is_cafe,
  is_bar,
  is_historic
FROM (
  SELECT r.*,
    -- Etiket yoksa karşılaştırmalar NULL döner: coalesce ile false yapılır
    has_name AND coalesce(tags->>'amenity' = 'cafe', false) AS is_cafe,
    has_name AND coalesce(tags->>'amenity' IN ('bar', 'pub', 'biergarten'), false) AS is_bar,
    has_name AND coalesce(
      (tags ? 'historic'
        AND tags->>'historic' !~ '^(memorial|boundary_stone|milestone|wayside_cross|wayside_shrine|yes|stone|marker|plaque|district|heritage)$')
      OR (tags ? 'historic' AND tags ? 'wikidata')
      OR tags->>'tourism' = 'museum'
      OR (tags->>'tourism' = 'attraction' AND tags ? 'wikidata'),
    false) AS is_historic
  FROM (SELECT *, coalesce(tags->>'name', '') <> '' AS has_name FROM osm_raw) r
  WHERE geom IS NOT NULL AND NOT ST_IsEmpty(geom)
) c
WHERE is_cafe OR is_bar OR is_historic
-- Kapalı yollar hem çizgi hem alan olarak gelir: alan tercih edilir (nokta yapının içine düşer)
ORDER BY osm_type, osm_id, GeometryType(geom) IN ('POLYGON', 'MULTIPOLYGON') DESC;

\echo '3/4 indeksler kuruluyor'
ALTER TABLE osm_places_new ADD CONSTRAINT osm_places_new_pkey PRIMARY KEY (osm_type, osm_id);
CREATE INDEX osm_places_new_cafe ON osm_places_new USING gist (geog) WHERE is_cafe;
CREATE INDEX osm_places_new_bar ON osm_places_new USING gist (geog) WHERE is_bar;
CREATE INDEX osm_places_new_historic ON osm_places_new USING gist (geog) WHERE is_historic;
ANALYZE osm_places_new;
DROP TABLE osm_raw;

\if :dry_run
\echo 'deneme: veri osm_places_new tablosunda bırakıldı, uygulamanın verisi değişmedi'
SELECT count(*) AS "yer sayısı", count(*) FILTER (WHERE is_cafe) AS kafe, count(*) FILTER (WHERE is_bar) AS bar,
       count(*) FILTER (WHERE is_historic) AS tarihi FROM osm_places_new;
\quit
\endif

\echo '4/4 yeni veri devreye alınıyor'
BEGIN;
DROP TABLE osm_places;
ALTER TABLE osm_places_new RENAME TO osm_places;
ALTER TABLE osm_places RENAME CONSTRAINT osm_places_new_pkey TO osm_places_pkey;
ALTER INDEX osm_places_new_cafe RENAME TO osm_places_cafe;
ALTER INDEX osm_places_new_bar RENAME TO osm_places_bar;
ALTER INDEX osm_places_new_historic RENAME TO osm_places_historic;
INSERT INTO osm_import (id, source, data_date, row_count, imported_at)
VALUES (1, :'source', NULLIF(:'data_date', '')::date, (SELECT count(*) FROM osm_places), now())
ON CONFLICT (id) DO UPDATE
  SET source = EXCLUDED.source, data_date = EXCLUDED.data_date,
      row_count = EXCLUDED.row_count, imported_at = EXCLUDED.imported_at;
COMMIT;

SELECT row_count AS "yer sayısı", data_date AS "veri tarihi", source AS kaynak FROM osm_import;
SELECT count(*) FILTER (WHERE is_cafe) AS kafe, count(*) FILTER (WHERE is_bar) AS bar,
       count(*) FILTER (WHERE is_historic) AS tarihi FROM osm_places;
