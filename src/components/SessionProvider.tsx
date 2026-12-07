"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { markKey, type MarkKind, type MarkStatus, type TravelMark } from "@/lib/travel-map";

export type SessionUser = { id: number; email: string; name: string | null };

type SessionState = {
  /** undefined: henüz yükleniyor; null: giriş yok */
  user: SessionUser | null | undefined;
  marks: TravelMark[];
  tripItems: number;
  refresh: () => Promise<void>;
  /** İşaretle (status) ya da kaldır (null). Arayüz hemen güncellenir, sonra sunucuyla eşitlenir. */
  mark: (kind: MarkKind, ref: string, status: MarkStatus | null, preview?: Partial<TravelMark>) => Promise<boolean>;
  /** Giriş sayfasına, dönüşte bu sayfaya (ve istenirse bir eyleme) gelecek şekilde yönlendirir */
  goLogin: (extra?: Record<string, string>) => void;
  setTripItems: (n: number) => void;
};

const Ctx = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null | undefined>(undefined);
  const [marks, setMarks] = useState<TravelMark[]>([]);
  const [tripItems, setTripItems] = useState(0);
  const router = useRouter();
  const pathname = usePathname();
  const seq = useRef(0);

  const refresh = useCallback(async () => {
    const id = ++seq.current;
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      const data = (await res.json()) as {
        user: SessionUser | null;
        marks: TravelMark[];
        trips: { items: number };
      };
      if (id !== seq.current) return;
      setUser(data.user);
      setMarks(data.marks ?? []);
      setTripItems(data.trips?.items ?? 0);
    } catch {
      if (id === seq.current) setUser((u) => (u === undefined ? null : u));
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const goLogin = useCallback(
    (extra?: Record<string, string>) => {
      const url = new URL(window.location.href);
      for (const [k, v] of Object.entries(extra ?? {})) url.searchParams.set(k, v);
      // locale öneki olmadan, uygulama içi yol
      const next = `${pathname}${url.search}`;
      router.push(`/login?next=${encodeURIComponent(next)}`);
    },
    [pathname, router],
  );

  const mark = useCallback<SessionState["mark"]>(
    async (kind, ref, status, preview) => {
      const before = marks;
      const key = markKey(kind, ref);
      // İyimser güncelleme: harita ve düğmeler anında değişsin
      setMarks((cur) => {
        const rest = cur.filter((m) => markKey(m.kind, m.ref) !== key);
        if (!status) return rest;
        const prev = cur.find((m) => markKey(m.kind, m.ref) === key);
        return [
          ...rest,
          {
            kind,
            ref,
            status,
            country: prev?.country ?? preview?.country ?? (kind === "country" ? ref : ""),
            name: prev?.name ?? preview?.name ?? ref,
            nameTr: prev?.nameTr ?? preview?.nameTr,
            lat: prev?.lat ?? preview?.lat,
            lng: prev?.lng ?? preview?.lng,
          },
        ];
      });
      try {
        // keepalive: tıkladıktan hemen sonra sayfa yenilense ya da kapansa da istek yarıda kesilmesin
        const res = status
          ? await fetch("/api/me/places", {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ kind, ref, status }),
              keepalive: true,
            })
          : await fetch(`/api/me/places?kind=${kind}&ref=${encodeURIComponent(ref)}`, {
              method: "DELETE",
              keepalive: true,
            });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { marks: TravelMark[] };
        setMarks(data.marks);
        return true;
      } catch {
        setMarks(before);
        return false;
      }
    },
    [marks],
  );

  // Girişten dönüşte bekleyen işareti uygula (?mark=city:745044:visited), sonra adresten sil.
  // Giriş sayfasından hedef sayfaya geçince (pathname değişince) çalışır.
  useEffect(() => {
    if (!user) return;
    const url = new URL(window.location.href);
    const pending = url.searchParams.get("mark");
    if (!pending) return;
    url.searchParams.delete("mark");
    window.history.replaceState(null, "", url);
    const [kind, ref, status] = pending.split(":");
    if ((kind === "country" || kind === "city") && ref && (status === "visited" || status === "wish")) {
      mark(kind, ref, status);
    }
    // mark her işaret değişiminde yenilenir; yalnızca kullanıcı ve sayfa değişiminde çalışsın
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, pathname]);

  const value = useMemo(
    () => ({ user, marks, tripItems, refresh, mark, goLogin, setTripItems }),
    [user, marks, tripItems, refresh, mark, goLogin],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): SessionState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSession must be used inside SessionProvider");
  return v;
}
