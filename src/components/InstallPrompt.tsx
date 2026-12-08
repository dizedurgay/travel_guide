"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { DISMISS_KEY, dismissalActive, isIos, isStandalone, promptInstall, useCanInstall } from "@/lib/install";

/** Sayfa açılır açılmaz araya girmesin diye kısa bir bekleme */
const SHOW_DELAY_MS = 4000;

function readDismissed(): string | null {
  try {
    return localStorage.getItem(DISMISS_KEY);
  } catch {
    return null;
  }
}

/**
 * "Ana ekrana ekle" alt bildirimi. Chrome/Edge/Android'de tarayıcının yükleme penceresini açar,
 * iPhone/iPad'de Paylaş menüsü talimatını gösterir. Uygulama içinden açıldıysa ya da son 30 günde
 * "Şimdi değil" denildiyse görünmez.
 */
export function InstallPrompt() {
  const t = useTranslations("pwa");
  const canInstall = useCanInstall();
  const [eligible, setEligible] = useState(false);
  const [ios, setIos] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (isStandalone() || dismissalActive(readDismissed(), Date.now())) return;
    const timer = setTimeout(() => {
      setIos(isIos(navigator.userAgent, navigator.maxTouchPoints));
      setEligible(true);
    }, SHOW_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  function dismiss() {
    setHidden(true);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {}
  }

  async function install() {
    const accepted = await promptInstall();
    if (accepted) setHidden(true);
    else dismiss();
  }

  if (!eligible || hidden || (!canInstall && !ios)) return null;

  return (
    <div
      role="dialog"
      aria-labelledby="tg-install-title"
      className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md items-start gap-3 rounded-2xl border border-line bg-panel/95 p-4 shadow-2xl backdrop-blur"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-192.png" alt="" width={44} height={44} className="h-11 w-11 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1">
        <p id="tg-install-title" className="text-sm font-bold">
          {t("installTitle")}
        </p>
        <p className="mt-0.5 text-xs text-muted">{ios ? t("iosHint") : t("installBody")}</p>
        <div className="mt-3 flex gap-2">
          {!ios && (
            <button
              type="button"
              onClick={install}
              className="min-h-11 rounded-lg bg-accent px-4 text-sm font-bold text-accent-ink hover:brightness-110"
            >
              {t("install")}
            </button>
          )}
          <button
            type="button"
            onClick={dismiss}
            className="min-h-11 rounded-lg border border-line px-4 text-sm font-semibold text-muted hover:text-white"
          >
            {ios ? t("close") : t("later")}
          </button>
        </div>
      </div>
    </div>
  );
}
