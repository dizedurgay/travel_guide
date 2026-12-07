"use client";

import "leaflet/dist/leaflet.css";
import { useTranslations } from "next-intl";
import { AttributionControl, CircleMarker, MapContainer, TileLayer, ZoomControl } from "react-leaflet";

export default function MiniMap({ lat, lng }: { lat: number; lng: number }) {
  const t = useTranslations("map");
  return (
    <MapContainer
      center={[lat, lng]}
      zoom={16}
      scrollWheelZoom={false}
      zoomControl={false}
      attributionControl={false}
      className="h-64 w-full rounded-xl"
    >
      {/* Leaflet'in varsayılan İngilizce düğme başlıkları yerine çevrilmiş olanlar */}
      <ZoomControl position="topleft" zoomInTitle={t("zoomIn")} zoomOutTitle={t("zoomOut")} />
      <AttributionControl position="bottomright" prefix='<a href="https://leafletjs.com">Leaflet</a>' />
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <CircleMarker
        center={[lat, lng]}
        radius={10}
        pathOptions={{ color: "#1a1400", weight: 3, fillColor: "#f5c518", fillOpacity: 1 }}
      />
    </MapContainer>
  );
}
