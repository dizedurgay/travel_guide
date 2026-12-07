"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";

/** Şehrin yerel saati (yalnızca tarayıcıda, hidrasyon farkı olmasın diye) */
export function LocalTime({ timezone }: { timezone: string }) {
  const locale = useLocale();
  const t = useTranslations("city");
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  if (!now) return null;
  const time = new Intl.DateTimeFormat(locale, {
    timeZone: timezone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(now);
  return <span>{t("localTime", { time })}</span>;
}
