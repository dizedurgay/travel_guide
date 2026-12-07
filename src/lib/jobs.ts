import "server-only";
import { refreshCityPlaces } from "./overpass";
import { fetchWikiInfos } from "./wiki";
import type { Category, City } from "./types";

export type Job = {
  status: "pending" | "done" | "error";
  startedAt: number;
  finishedAt?: number;
  error?: string;
};

const KEEP_FINISHED_MS = 10 * 60_000;
const g = globalThis as unknown as { __tgJobs?: Map<string, Job> };
const jobs = (g.__tgJobs ??= new Map<string, Job>());

const jobKey = (city: City, category: Category) => `places:${city.id}:${category}`;

function sweep() {
  const now = Date.now();
  for (const [k, j] of jobs) {
    if (j.finishedAt && now - j.finishedAt > KEEP_FINISHED_MS) jobs.delete(k);
  }
}

export function getPlacesJob(city: City, category: Category): Job | undefined {
  return jobs.get(jobKey(city, category));
}

export function clearPlacesJob(city: City, category: Category) {
  jobs.delete(jobKey(city, category));
}

/**
 * Şehir/kategori için Overpass + Wikipedia toplama işini arka planda başlatır (zaten çalışıyorsa onu döndürür).
 * İş, isteği yapan kullanıcı sayfadan ayrılsa da tamamlanır ve sonucu önbelleğe yazar.
 */
export function ensurePlacesJob(city: City, category: Category): Job {
  sweep();
  const key = jobKey(city, category);
  const existing = jobs.get(key);
  if (existing?.status === "pending") return existing;

  const job: Job = { status: "pending", startedAt: Date.now() };
  jobs.set(key, job);
  (async () => {
    const places = await refreshCityPlaces(city, category);
    // Wiki bilgilerini de önceden çek: liste ilk gösterildiğinde beklenmesin
    await fetchWikiInfos(places.map((p) => p.wikidata).filter((q): q is string => !!q)).catch(() => {});
  })().then(
    () => {
      job.status = "done";
      job.finishedAt = Date.now();
    },
    (err) => {
      job.status = "error";
      job.error = (err as Error).message;
      job.finishedAt = Date.now();
      console.warn(`[jobs] ${key} failed:`, job.error);
    },
  );
  return job;
}
