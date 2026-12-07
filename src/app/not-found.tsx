"use client";

import Link from "next/link";
import "./globals.css";

/** Dil önekinin dışındaki tanımsız yollar için (dil bilinmediğinden iki dilli) */
export default function RootNotFound() {
  return (
    <html lang="tr">
      <body className="grid min-h-dvh place-items-center bg-[#0b0d10] p-6 text-center text-[#e8ebf0]">
        <div>
          <div className="text-6xl font-extrabold text-[#f5c518]">404</div>
          <p className="mt-3">Sayfa bulunamadı.</p>
          <p className="text-sm text-[#9aa3b2]">Page not found.</p>
          <Link href="/tr" className="mt-5 inline-block rounded-lg bg-[#f5c518] px-4 py-2 text-sm font-bold text-[#1a1400]">
            Dünyaya dön · Back to the globe
          </Link>
        </div>
      </body>
    </html>
  );
}
