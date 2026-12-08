"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { promptInstall, useCanInstall } from "@/lib/install";
import { useSession } from "./SessionProvider";

function BagIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M6 7h12l-1 13H7L6 7Z" />
      <path d="M9 7V5a3 3 0 0 1 6 0v2" />
    </svg>
  );
}

/** Header'ın sağındaki giriş düğmesi / kullanıcı menüsü ve plan rozeti */
export function UserMenu() {
  const t = useTranslations("nav");
  const tPwa = useTranslations("pwa");
  const canInstall = useCanInstall();
  const { user, tripItems, refresh } = useSession();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  useEffect(() => setOpen(false), [pathname]);

  if (user === undefined) return <div className="h-11 w-11 shrink-0 animate-pulse rounded-full bg-panel-2 md:h-9 md:w-9" aria-hidden />;

  if (!user) {
    const onAuthPage = pathname === "/login" || pathname === "/register";
    return (
      <Link
        href={onAuthPage ? "/login" : `/login?next=${encodeURIComponent(pathname)}`}
        aria-label={t("login")}
        className="flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-sm font-bold text-accent-ink hover:brightness-110 md:min-h-0 md:min-w-0"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21a8 8 0 0 1 16 0" />
        </svg>
        <span className="hidden sm:inline">{t("login")}</span>
      </Link>
    );
  }

  const initial = (user.name || user.email).trim().charAt(0).toLocaleUpperCase();

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setOpen(false);
    await refresh();
    router.push("/");
    router.refresh();
  }

  return (
    <div className="flex shrink-0 items-center gap-2">
      <Link
        href="/plans"
        className="relative grid h-11 w-11 place-items-center rounded-lg border border-line text-muted hover:text-white md:h-9 md:w-9"
        aria-label={t("planBadge", { count: tripItems })}
        title={t("plans")}
      >
        <BagIcon />
        {tripItems > 0 && (
          <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-[11px] font-extrabold text-accent-ink">
            {tripItems > 99 ? "99+" : tripItems}
          </span>
        )}
      </Link>
      <div ref={ref} className="relative">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={t("userMenu")}
          className="grid h-11 w-11 place-items-center rounded-full bg-accent text-sm font-extrabold text-accent-ink hover:brightness-110 md:h-9 md:w-9"
        >
          {initial}
        </button>
        {open && (
          <div
            role="menu"
            className="absolute right-0 top-13 z-50 w-56 md:top-11 overflow-hidden rounded-xl border border-line bg-panel shadow-2xl"
          >
            <div className="border-b border-line px-4 py-3">
              {user.name && <div className="truncate text-sm font-bold">{user.name}</div>}
              <div className="truncate text-xs text-muted">{user.email}</div>
            </div>
            <Link role="menuitem" href="/account" className="block px-4 py-3 text-sm hover:bg-panel-2 md:py-2.5">
              {t("account")}
            </Link>
            <Link role="menuitem" href="/plans" className="flex items-center justify-between px-4 py-3 text-sm hover:bg-panel-2 md:py-2.5">
              {t("plans")}
              {tripItems > 0 && <span className="text-xs text-muted">{tripItems}</span>}
            </Link>
            {canInstall && (
              <button
                role="menuitem"
                type="button"
                onClick={() => {
                  setOpen(false);
                  void promptInstall();
                }}
                className="block w-full px-4 py-3 text-left text-sm hover:bg-panel-2 md:py-2.5"
              >
                {tPwa("installMenu")}
              </button>
            )}
            <button
              role="menuitem"
              type="button"
              onClick={logout}
              className="block w-full border-t border-line px-4 py-3 text-left md:py-2.5 text-sm text-muted hover:bg-panel-2 hover:text-white"
            >
              {t("logout")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
