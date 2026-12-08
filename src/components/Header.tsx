import { Suspense } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { SearchBox } from "./SearchBox";
import { LocaleSwitcher } from "./LocaleSwitcher";
import { UserMenu } from "./UserMenu";

export function Header() {
  const t = useTranslations("nav");
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-ink/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4">
        <Link href="/" aria-label={t("brand")} className="-m-1.5 flex shrink-0 items-center gap-2 p-1.5 font-extrabold tracking-tight md:m-0 md:p-0">
          <span className="grid h-8 w-8 place-items-center rounded-md bg-accent text-accent-ink" aria-hidden>
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2">
              <circle cx="12" cy="12" r="9" />
              <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
            </svg>
          </span>
          <span className="hidden sm:inline">{t("brand")}</span>
        </Link>
        <div className="min-w-0 flex-1">
          <SearchBox />
        </div>
        <Suspense fallback={<div className="w-[74px]" />}>
          <LocaleSwitcher />
        </Suspense>
        <UserMenu />
      </div>
    </header>
  );
}
