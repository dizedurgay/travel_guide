"use client";

import type { Category } from "@/lib/types";
import { useCuisineLabel, useKindLabel } from "./useKindLabel";

export function KindLabel({ kind, category }: { kind: string; category?: Category }) {
  return <>{useKindLabel()(kind, category)}</>;
}

export function CuisineLabel({ cuisine, prefix = "" }: { cuisine?: string; prefix?: string }) {
  const label = useCuisineLabel()(cuisine);
  return label ? (
    <>
      {prefix}
      {label}
    </>
  ) : null;
}

/** Yer sayfasındaki "Mutfak" satırı; çevrilebilen bir değer yoksa hiç gösterilmez */
export function CuisineRow({ label, cuisine }: { label: string; cuisine?: string }) {
  const value = useCuisineLabel()(cuisine);
  if (!value) return null;
  return (
    <div className="grid grid-cols-[90px_1fr] gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 break-words">{value}</dd>
    </div>
  );
}
