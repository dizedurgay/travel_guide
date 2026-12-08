/** Ülke bayrağı (public/flags/XX.svg, country-flag-icons - MIT) */
export function Flag({ iso, className = "h-4 w-6" }: { iso: string | null | undefined; className?: string }) {
  if (!iso || !/^[A-Z]{2}$/.test(iso)) return null;
  return (
    <img
      src={`/flags/${iso}.svg`}
      alt=""
      loading="lazy"
      decoding="async"
      className={`inline-block rounded-[3px] object-cover shadow ${className}`}
    />
  );
}
