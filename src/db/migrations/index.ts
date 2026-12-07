import m0001 from "./0001_init";
import m0002 from "./0002_osm_places";

/**
 * Sıralı migration listesi. Kurallar:
 * - Uygulanmış bir migration'ı asla değiştirme (checksum tutmaz, uygulama açılmaz); yeni dosya ekle.
 * - Kimlikler artan sırada; her migration kendi transaction'ında çalışır.
 * - Yayındaki veriyi koruyacak biçimde yaz (ör. sütun eklerken DEFAULT ver, silmeden önce taşı).
 */
export const MIGRATIONS: { id: string; sql: string }[] = [
  { id: "0001_init", sql: m0001 },
  { id: "0002_osm_places", sql: m0002 },
];
