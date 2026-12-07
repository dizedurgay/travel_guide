/** Aramada büyük/küçük harf ve aksan farklarını yok sayar (İstanbul = istanbul = Istanbul) */
export function fold(s: string): string {
  return s
    .replace(/ı/g, "i")
    .replace(/İ/g, "I")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}
