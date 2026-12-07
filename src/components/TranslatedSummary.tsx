"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";

type State =
  | { status: "ready"; text: string; url: string }
  | { status: "pending" }
  | { status: "none" };

/**
 * Türkçe maddesi olmayan yerin özeti: çeviri hazır değilse sunucuyu yoklar, gelince gösterir.
 * Sayfada hiçbir zaman İngilizce metin görünmez.
 */
export function TranslatedSummary({ qid, fallbackUrl }: { qid: string; fallbackUrl: string }) {
  const t = useTranslations("place");
  const locale = useLocale();
  const [state, setState] = useState<State>({ status: "pending" });

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    let tries = 0;
    const poll = async () => {
      try {
        const res = await fetch(`/api/translate/summary?qid=${qid}&lang=${locale}`, { cache: "no-store" });
        const data = (await res.json()) as State;
        if (stop) return;
        if (data.status === "pending" && tries++ < 90) {
          timer = setTimeout(poll, tries < 5 ? 2000 : 4000);
          return;
        }
        setState(data.status === "pending" ? { status: "none" } : data);
      } catch {
        if (!stop) setState({ status: "none" });
      }
    };
    poll();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [qid, locale]);

  if (state.status === "pending") {
    return (
      <p className="mt-3 flex items-center gap-2 text-sm text-muted">
        <span className="h-3 w-3 animate-spin rounded-full border-2 border-accent border-t-transparent" />
        {t("translating")}
      </p>
    );
  }
  if (state.status === "none") {
    return (
      <a href={fallbackUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm font-semibold text-accent hover:underline">
        {t("readMoreEn")} ↗
      </a>
    );
  }
  return <MachineTranslation text={state.text} url={state.url} />;
}

export function MachineTranslation({ text, url }: { text: string; url: string }) {
  const t = useTranslations("place");
  return (
    <>
      <p className="mt-3 leading-relaxed text-[#d4d9e1]">{text}</p>
      <p className="mt-3 text-xs text-muted">
        {t("machineTranslated")} ·{" "}
        <a href={url} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent hover:underline">
          {t("original")} ↗
        </a>
      </p>
    </>
  );
}
