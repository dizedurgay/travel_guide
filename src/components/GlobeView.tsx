"use client";

import Globe, { type GlobeMethods } from "react-globe.gl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MarkStatus } from "@/lib/travel-map";
import type { City } from "@/lib/types";

export type CountryFeature = {
  type: "Feature";
  properties: { iso: string | null; en: string; tr: string; lat: number; lng: number };
  geometry: { type: "Polygon" | "MultiPolygon"; coordinates: number[][][] | number[][][][] };
};

/** Seçili ülke: haritada poligonu olmayan küçük ülkeler (Malta, Singapur…) için feature boş olabilir */
export type SelectedCountry = {
  iso: string | null;
  names: { tr: string; en: string };
  lat: number;
  lng: number;
  feature?: CountryFeature;
};

type Props = {
  countries: CountryFeature[];
  selected: SelectedCountry | null;
  cities: City[];
  locale: string;
  onSelect: (c: CountryFeature) => void;
  onCity: (c: City) => void;
  /** Kullanıcının harita işaretleri: ülke ISO → durum, şehir kimliği → durum */
  countryStatus?: Map<string, MarkStatus>;
  cityStatus?: Map<string, MarkStatus>;
  /** Sadece gösterim (hesap sayfasındaki önizleme): tıklama ve odaklanma yok */
  readOnly?: boolean;
  initialAltitude?: number;
};

const STATUS_COLOR: Record<MarkStatus, { cap: string; capHover: string; stroke: string; dot: string }> = {
  visited: { cap: "rgba(34,197,94,0.48)", capHover: "rgba(34,197,94,0.68)", stroke: "#4ade80", dot: "#22c55e" },
  wish: { cap: "rgba(249,115,22,0.45)", capHover: "rgba(249,115,22,0.65)", stroke: "#fb923c", dot: "#f97316" },
};

/** Ülkenin kaba genişliğine göre kamera yüksekliği */
function altitudeFor(f: CountryFeature): number {
  let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
  const walk = (c: unknown): void => {
    if (typeof (c as number[])[0] === "number") {
      const [lng, lat] = c as number[];
      minLat = Math.min(minLat, lat); maxLat = Math.max(maxLat, lat);
      minLng = Math.min(minLng, lng); maxLng = Math.max(maxLng, lng);
    } else (c as unknown[]).forEach(walk);
  };
  walk(f.geometry.coordinates);
  const span = Math.max(maxLat - minLat, Math.min(maxLng - minLng, 120) * 0.7);
  return Math.min(2.2, Math.max(0.45, span / 28));
}

const EMPTY = new Map<string, MarkStatus>();

export default function GlobeView({
  countries,
  selected,
  cities,
  locale,
  onSelect,
  onCity,
  countryStatus = EMPTY,
  cityStatus = EMPTY,
  readOnly = false,
  initialAltitude,
}: Props) {
  const globeRef = useRef<GlobeMethods | undefined>(undefined);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState<CountryFeature | null>(null);
  const onCityRef = useRef(onCity);
  onCityRef.current = onCity;

  // Kapsayıcının boyutunu takip et
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // İlk açılış: otomatik dönme yok, kullanıcı elle döndürür
  const ready = size.w > 0;
  useEffect(() => {
    const g = globeRef.current;
    if (!g || !ready) return;
    const controls = g.controls();
    controls.autoRotate = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.rotateSpeed = 0.6;
    controls.zoomSpeed = 0.8;
    controls.minDistance = 130;
    controls.maxDistance = 600;
    // Dar (dikey) ekranlarda dünyanın tamamı görünsün diye kamera biraz daha uzakta başlar
    g.pointOfView({ lat: 30, lng: 25, altitude: initialAltitude ?? (size.w < size.h ? 3.4 : 2.3) }, 0);
    if (readOnly) controls.enableZoom = false;
    // Uçtan uca testlerde ülke koordinatını ekrana çevirebilmek için (yalnızca geliştirme)
    if (process.env.NODE_ENV !== "production" && !readOnly) (window as unknown as { __globe?: GlobeMethods }).__globe = g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // Seçilen ülkeye odaklan (aynı ülke için koordinat değişmedikçe tekrar dönme)
  const focusKey = selected ? `${selected.iso}|${selected.lat}|${selected.lng}` : null;
  useEffect(() => {
    if (!selected || !globeRef.current || !ready) return;
    // Poligonu olmayanlar (Malta, Singapur…) haritadaki en küçük ülkeler: yakından göster
    const altitude = selected.feature ? altitudeFor(selected.feature) : 0.3;
    globeRef.current.pointOfView({ lat: selected.lat, lng: selected.lng, altitude }, 1200);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey, ready]);
  const selFeature = selected?.feature ?? null;

  const name = (f: CountryFeature) => (locale === "tr" ? f.properties.tr : f.properties.en);
  const statusOf = (d: object) => {
    const iso = (d as CountryFeature).properties.iso;
    return iso ? countryStatus.get(iso) : undefined;
  };

  const maxPop = useMemo(() => Math.max(1, ...cities.map((c) => c.population)), [cities]);

  // Sabit referans: değişirse globe.gl tüm şehir etiketlerini baştan oluşturur
  const cityElement = useCallback(
    (d: object) => {
      const c = d as City;
      const el = document.createElement("button");
      const scale = 0.75 + 0.5 * Math.sqrt(c.population / maxPop);
      el.type = "button";
      const label = c.names?.[locale as "tr" | "en"] ?? c.name;
      const dot = STATUS_COLOR[cityStatus.get(c.id) as MarkStatus]?.dot ?? "#f5c518";
      el.title = label;
      el.style.cssText = `pointer-events:auto;cursor:pointer;display:flex;align-items:center;gap:5px;
        transform:translate(-5px,-50%);background:none;border:0;padding:0;font:600 ${Math.round(11 * scale)}px/1 var(--font-sans);
        color:#fff;text-shadow:0 1px 3px #000,0 0 6px #000;white-space:nowrap;`;
      el.innerHTML = `<span style="width:${Math.round(8 * scale)}px;height:${Math.round(8 * scale)}px;border-radius:50%;
        background:${dot};box-shadow:0 0 0 2px rgba(0,0,0,.55),0 0 10px ${dot};flex:none"></span>`;
      el.append(document.createTextNode(label));
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        onCityRef.current(c);
      });
      return el;
    },
    [maxPop, cityStatus, locale],
  );

  return (
    <div ref={wrapRef} className="absolute inset-0 cursor-grab active:cursor-grabbing">
      {ready && (
        <Globe
          ref={globeRef}
          width={size.w}
          height={size.h}
          backgroundColor="#0b0d10"
          backgroundImageUrl="/textures/night-sky.png"
          globeImageUrl="/textures/earth-blue-marble.jpg"
          bumpImageUrl="/textures/earth-topology.png"
          showAtmosphere
          atmosphereColor="#8ec5ff"
          atmosphereAltitude={0.18}
          polygonsData={countries}
          polygonAltitude={(d) => (d === selFeature ? 0.025 : d === hover ? 0.018 : 0.006)}
          polygonCapColor={(d) => {
            if (d === selFeature) return "rgba(245,197,24,0.55)";
            const st = statusOf(d);
            if (st) return d === hover ? STATUS_COLOR[st].capHover : STATUS_COLOR[st].cap;
            return d === hover ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.04)";
          }}
          polygonSideColor={(d) => {
            const st = statusOf(d);
            return st && d !== selFeature ? STATUS_COLOR[st].cap : "rgba(245,197,24,0.12)";
          }}
          polygonStrokeColor={(d) => {
            if (d === selFeature) return "#f5c518";
            const st = statusOf(d);
            if (st) return STATUS_COLOR[st].stroke;
            return d === hover ? "#ffffff" : "rgba(255,255,255,0.28)";
          }}
          polygonLabel={(d) => `<div class="globe-tip">${name(d as CountryFeature)}</div>`}
          polygonsTransitionDuration={250}
          onPolygonHover={(d) => !readOnly && setHover(d as CountryFeature | null)}
          onPolygonClick={(d) => !readOnly && onSelect(d as CountryFeature)}
          htmlElementsData={cities}
          htmlLat={(d) => (d as City).lat}
          htmlLng={(d) => (d as City).lng}
          htmlAltitude={0.03}
          htmlElement={cityElement}
        />
      )}
    </div>
  );
}
