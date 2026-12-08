"use client";

import { useEffect } from "react";

/**
 * public/sw.js'i yalnızca üretimde kaydeder. Geliştirmede önbellek kod değişikliklerini gizlemesin diye
 * kaydolmaz; daha önce kalmış bir kayıt varsa siler.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") {
      void navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister()));
      return;
    }
    const register = () =>
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((err) => {
        console.warn("[sw] kaydedilemedi:", err);
      });
    // Sayfanın kendi yüklemesiyle yarışmasın
    if (document.readyState === "complete") void register();
    else window.addEventListener("load", register, { once: true });
  }, []);
  return null;
}
