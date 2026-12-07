"use client";

/** Düzenin kendisi çöktüğünde gösterilir; çeviri sağlayıcısı olmadığından iki dilli */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="tr">
      <body style={{ background: "#0b0d10", color: "#e8ebf0", fontFamily: "system-ui, sans-serif" }}>
        <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", textAlign: "center", padding: 24 }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 700 }}>Bir şeyler ters gitti</h1>
            <p style={{ color: "#9aa3b2" }}>Something went wrong.</p>
            <button
              onClick={reset}
              style={{ marginTop: 16, background: "#f5c518", color: "#1a1400", border: 0, borderRadius: 8, padding: "8px 16px", fontWeight: 700 }}
            >
              Tekrar dene · Try again
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
