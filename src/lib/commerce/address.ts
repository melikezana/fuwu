/**
 * Sipariş adresi (Getir / Trendyol Go kalıbı): konumdan gelen ya da yazılan satır + site / apartman adı + kat + daire.
 * Veritabanında tek adres metni tutulur; parçalar burada tek, okunur satıra çevrilir. Ustanın kapıyı bulması için yeterli.
 */
export type AddressParts = { line: string; site?: string | null; floor?: string | null; flat?: string | null };

const fold = (value: string) => value.toLocaleLowerCase("tr").replace(/\s+/g, " ").trim();

export function composeAddress({ line, site, floor, flat }: AddressParts) {
  const base = line.trim().replace(/[,\s]+$/, "");
  const name = site?.trim() ?? "";
  const parts = [
    base,
    name && !fold(base).includes(fold(name)) ? name : "",
    floor?.trim() ? `Kat ${floor.trim()}` : "",
    flat?.trim() ? `Daire ${flat.trim()}` : "",
  ].filter(Boolean);
  return parts.join(", ").slice(0, 1000);
}
