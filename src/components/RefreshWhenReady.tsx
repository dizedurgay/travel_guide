"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

/** Yenileme aralıkları: önce sık, sonra seyrek (toplam ~100 sn) */
const DELAYS_MS = [4000, 8000, 15000, 30000, 45000];

/**
 * Sunucu bir kısım veriyi (ör. Wiki puanları) henüz hazırlayamadıysa sayfayı artan aralıklarla sessizce
 * yeniler. Veri hazır olunca sunucu bu bileşeni artık göstermez ve yenileme durur.
 */
export function RefreshWhenReady() {
  const router = useRouter();
  const count = useRef(0);
  useEffect(() => {
    const delay = DELAYS_MS[count.current];
    if (delay == null) return;
    const id = setTimeout(() => {
      count.current += 1;
      router.refresh();
    }, delay);
    return () => clearTimeout(id);
  });
  return null;
}
