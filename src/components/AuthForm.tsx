"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { useSession } from "./SessionProvider";

/** Uygulama içi, güvenli bir geri dönüş yolu (başka siteye yönlendirmeyi engeller) */
function safeNext(v: string | null): string {
  if (!v || !v.startsWith("/") || v.startsWith("//") || v.startsWith("/\\")) return "/";
  return v;
}

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const t = useTranslations("auth");
  const search = useSearchParams();
  const next = safeNext(search.get("next"));
  const router = useRouter();
  const { refresh } = useSession();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: form.get("email"),
          password: form.get("password"),
          ...(mode === "register" ? { name: form.get("name") } : {}),
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        const known = ["invalid_credentials", "invalid_email", "weak_password", "email_taken", "rate_limited"];
        setError(t(`errors.${known.includes(data.error ?? "") ? data.error : "generic"}` as "errors.generic"));
        return;
      }
      await refresh();
      router.replace(next);
      router.refresh();
    } catch {
      setError(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  const other = mode === "login" ? "/register" : "/login";
  const otherHref = next !== "/" ? `${other}?next=${encodeURIComponent(next)}` : other;

  return (
    <div className="mx-auto w-full max-w-sm px-4 py-12">
      <h1 className="text-2xl font-extrabold">{t(mode === "login" ? "loginTitle" : "registerTitle")}</h1>
      <p className="mt-1 text-sm text-muted">{t(mode === "login" ? "loginLead" : "registerLead")}</p>
      {search.get("next") && <p className="mt-3 rounded-lg bg-panel-2 px-3 py-2 text-sm">{t("loginRequired")}</p>}
      <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
        {mode === "register" && (
          <label className="block">
            <span className="text-sm font-semibold">{t("name")}</span>
            <input name="name" autoComplete="name" maxLength={60} className="field mt-1" />
          </label>
        )}
        <label className="block">
          <span className="text-sm font-semibold">{t("email")}</span>
          <input name="email" type="email" required autoComplete="email" className="field mt-1" />
        </label>
        <label className="block">
          <span className="text-sm font-semibold">{t("password")}</span>
          <input
            name="password"
            type="password"
            required
            minLength={mode === "register" ? 8 : undefined}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            className="field mt-1"
          />
          {mode === "register" && <span className="mt-1 block text-xs text-muted">{t("passwordHint")}</span>}
        </label>
        {error && (
          <p role="alert" className="rounded-lg border border-closed/40 bg-closed/10 px-3 py-2 text-sm text-closed">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-lg bg-accent py-2.5 font-bold text-accent-ink hover:brightness-110 disabled:opacity-60"
        >
          {t(mode === "login" ? "submitLogin" : "submitRegister")}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        {t(mode === "login" ? "noAccount" : "haveAccount")}{" "}
        <Link href={otherHref} className="-my-3 inline-block py-3 font-semibold text-accent hover:underline md:my-0 md:py-0">
          {t(mode === "login" ? "toRegister" : "toLogin")}
        </Link>
      </p>
      {mode === "register" && <p className="mt-3 text-center text-xs text-muted">{t("noReset")}</p>}
    </div>
  );
}
