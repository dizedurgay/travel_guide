import { notFound } from "next/navigation";

/** Tanımsız her yol (ör. /tr/olmayan-sayfa) dile uygun 404 sayfasını göstersin */
export default function CatchAll() {
  notFound();
}
