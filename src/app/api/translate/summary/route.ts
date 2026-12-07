import { json } from "@/lib/api";
import { summaryTranslation } from "@/lib/translate";

/**
 * Yer özetinin makine çevirisi: 200 hazır, 202 hazırlanıyor (istemci yoklar), 200 + none (çeviri yok).
 * Yalnızca Wikidata kimliği alır; çevrilecek metni sunucu kendisi getirir (rastgele metin çevirtilemez).
 */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const qid = sp.get("qid") ?? "";
  const lang = sp.get("lang") === "en" ? "en" : "tr";
  if (!/^Q\d{1,12}$/.test(qid)) return json({ status: "none" }, 400);
  const r = await summaryTranslation(qid, lang);
  return json(r, r.status === "pending" ? 202 : 200);
}
