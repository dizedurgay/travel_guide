// "Ana ekrana ekle": tarayıcının yükleme olayını tek yerde tutar; alt bildirim ve kullanıcı menüsü aynı kaynağı okur.
import { useSyncExternalStore } from "react";

type InstallPromptEvent = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export const DISMISS_KEY = "tg_install_dismissed";
export const DISMISS_DAYS = 30;

/** "Şimdi değil" denmişse 30 gün boyunca bildirim gösterilmez. */
export function dismissalActive(dismissedAt: string | null, now: number): boolean {
  const at = Number(dismissedAt);
  if (!dismissedAt || !Number.isFinite(at)) return false;
  return now - at < DISMISS_DAYS * 24 * 60 * 60 * 1000;
}

/** iPhone/iPad: yükleme olayı yok, Paylaş menüsü talimatı gösterilir. iPadOS kendini Mac olarak tanıtır. */
export function isIos(userAgent: string, maxTouchPoints: number): boolean {
  return /iphone|ipad|ipod/i.test(userAgent) || (/macintosh/i.test(userAgent) && maxTouchPoints > 1);
}

let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());

// Olay sayfa açılır açılmaz gelebilir; dinleyici modül yüklenirken kurulur ki React'i beklerken kaçmasın.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // tarayıcının kendi bilgi çubuğu yerine bizim bildirimimiz
    deferred = e as InstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    emit();
  });
}

function subscribe(f: () => void) {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
}

/** Yükleme penceresi açılabiliyorsa true (Chrome, Edge, Android). */
export function useCanInstall(): boolean {
  return useSyncExternalStore(subscribe, () => deferred !== null, () => false);
}

/** Tarayıcının yükleme penceresini açar; kabul edildiyse true. Olay yalnızca bir kez kullanılabilir. */
export async function promptInstall(): Promise<boolean> {
  const e = deferred;
  if (!e) return false;
  deferred = null;
  emit();
  await e.prompt();
  const choice = await e.userChoice;
  return choice.outcome === "accepted";
}

export function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}
