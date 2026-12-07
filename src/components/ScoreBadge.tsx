import { useLocale } from "next-intl";

type Props = {
  label: string;
  value: number | null;
  help?: string;
  sub?: string;
  variant?: "wiki" | "user" | "combined";
  size?: "sm" | "lg";
};

const icons = {
  wiki: (
    <path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" fill="currentColor" />
  ),
  user: (
    <path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" fill="none" stroke="currentColor" strokeWidth="2" />
  ),
  combined: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" fill="none" stroke="currentColor" strokeWidth="2.2" />,
};

/** Puan rozeti: IMDb'deki gibi büyük sayı + /10 */
export function ScoreBadge({ label, value, help, sub, variant = "wiki", size = "lg" }: Props) {
  const locale = useLocale();
  // Türkçede ondalık ayırıcı virgül: 8,5
  const num = (v: number) => new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(v);
  const color = variant === "user" ? "text-sky-400" : "text-accent";
  if (size === "sm") {
    return (
      <span className="inline-flex items-center gap-1 tabular-nums" title={help ? `${label}: ${help}` : label}>
        <svg viewBox="0 0 24 24" className={`h-3.5 w-3.5 ${color}`} aria-hidden>
          {icons[variant]}
        </svg>
        <span className={value == null ? "text-muted" : "font-semibold"}>{value == null ? "—" : num(value)}</span>
      </span>
    );
  }
  return (
    <div className="flex flex-col gap-1" title={help}>
      <span className="text-[11px] font-bold uppercase tracking-wider text-muted">{label}</span>
      <div className="flex items-center gap-2">
        <svg viewBox="0 0 24 24" className={`h-7 w-7 ${color}`} aria-hidden>
          {icons[variant]}
        </svg>
        <span className="text-2xl font-bold tabular-nums">
          {value == null ? <span className="text-muted">—</span> : num(value)}
          {value != null && <span className="text-sm font-medium text-muted">/10</span>}
        </span>
      </div>
      {sub && <span className="text-xs text-muted">{sub}</span>}
    </div>
  );
}
