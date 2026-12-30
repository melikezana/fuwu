/** Türkçe harfleri sadeleştirir; eşleştirme büyük/küçük harf ve şapkadan etkilenmez. */
export function foldTurkish(value: string) {
  return value.toLocaleLowerCase("tr-TR")
    .replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ı/g, "i").replace(/ö/g, "o").replace(/ş/g, "s").replace(/ü/g, "u").replace(/â/g, "a").replace(/î/g, "i").replace(/û/g, "u")
    .replace(/[^a-z0-9'.:\- ]+/g, " ").replace(/\s+/g, " ").trim();
}
