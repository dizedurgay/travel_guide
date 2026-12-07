import type { Category } from "@/lib/types";

const paths: Record<Category, React.ReactNode> = {
  historic: <path d="M3 21h18M5 21V10m14 11V10M9 21v-7m6 7v-7M2 10l10-6 10 6z" />,
  cafe: (
    <>
      <path d="M4 8h13v5a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6z" />
      <path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 2v3m4-3v3" />
    </>
  ),
  bar: <path d="M5 4h14l-7 8zM12 12v8m-4 0h8" />,
};

export function CategoryIcon({ category, className = "h-5 w-5" }: { category: Category; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      {paths[category]}
    </svg>
  );
}
