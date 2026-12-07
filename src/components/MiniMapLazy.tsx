"use client";

import dynamic from "next/dynamic";

// Leaflet `window` kullandığı için sadece tarayıcıda yüklenir
export const MiniMapLazy = dynamic(() => import("./MiniMap"), {
  ssr: false,
  loading: () => <div className="h-64 w-full animate-pulse rounded-xl bg-panel-2" />,
});
