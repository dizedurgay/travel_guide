/** CORS başlığı (Access-Control-Allow-Origin: *) gönderdiği doğrulanan görsel sunucuları */
const CORS_IMAGE_HOSTS = new Set(["upload.wikimedia.org", "thumb.wikimedia.org"]);

/**
 * Wikimedia görsellerini çerezsiz (crossorigin="anonymous") ister: tarayıcı üçüncü taraf çerezlerini
 * göndermez ve kaydetmez. Başlığı göndermeyen sunucularda görsel kırılmasın diye yalnızca bilinen sunucular.
 */
export function imageCors(url: string | null | undefined): "anonymous" | undefined {
  if (!url) return undefined;
  try {
    return CORS_IMAGE_HOSTS.has(new URL(url).hostname) ? "anonymous" : undefined;
  } catch {
    return undefined;
  }
}
