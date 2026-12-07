/** Veritabanı bağlantı ayarları (uygulama ve komut satırı betikleri ortak kullanır) */

export const DEFAULT_DATABASE_URL = "postgres://travel:travel@localhost:5432/travel_guide";

/**
 * Geliştirmede DATABASE_URL yoksa Docker'daki yerel veritabanı kullanılır.
 * Üretimde (NODE_ENV=production) zorunludur: yanlışlıkla varsayılan şifreyle çalışılmasın.
 */
export function databaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const url = env.DATABASE_URL?.trim();
  if (url) return url;
  if (env.NODE_ENV === "production" && env.ALLOW_DEFAULT_DATABASE !== "1") {
    throw new Error(
      "DATABASE_URL tanımlı değil. Üretimde veritabanı adresini ortam değişkeniyle ver " +
        "(ör. postgres://kullanici:sifre@sunucu:5432/travel_guide?sslmode=verify-full). " +
        "Yerelde 'next start' ile denemek için .env.local dosyasına DATABASE_URL yaz.",
    );
  }
  return DEFAULT_DATABASE_URL;
}

export function poolMax(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.DATABASE_POOL_MAX);
  return Number.isInteger(n) && n > 0 && n <= 100 ? n : 10;
}
