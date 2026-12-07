/**
 * Yerel OSM verisi (npm run osm:import doldurur; scripts/osm/load.sql).
 * Tablo yapısı burada tanımlanır; içe aktarma aynı yapıda yeni bir tablo doldurup tek transaction'da takas eder.
 * Kategori bayrakları src/lib/overpass.ts → selectors() kurallarıyla aynıdır.
 */
const migration = /* sql */ `
CREATE TABLE IF NOT EXISTS osm_places (
  osm_type TEXT NOT NULL CHECK (osm_type IN ('node', 'way', 'relation')),
  osm_id BIGINT NOT NULL,
  tags JSONB NOT NULL,
  geog GEOGRAPHY(Point, 4326) NOT NULL,
  is_cafe BOOLEAN NOT NULL DEFAULT false,
  is_bar BOOLEAN NOT NULL DEFAULT false,
  is_historic BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (osm_type, osm_id)
);
CREATE INDEX IF NOT EXISTS osm_places_cafe ON osm_places USING gist (geog) WHERE is_cafe;
CREATE INDEX IF NOT EXISTS osm_places_bar ON osm_places USING gist (geog) WHERE is_bar;
CREATE INDEX IF NOT EXISTS osm_places_historic ON osm_places USING gist (geog) WHERE is_historic;

-- Son içe aktarmanın bilgisi (tek satır). Satır yoksa uygulama Overpass'a düşer.
CREATE TABLE IF NOT EXISTS osm_import (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  source TEXT NOT NULL,
  data_date DATE,
  row_count BIGINT NOT NULL,
  imported_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
`;

export default migration;
