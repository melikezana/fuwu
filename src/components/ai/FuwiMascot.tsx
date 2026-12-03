import { cn } from "@/lib/utils";

/**
 * Fuwi: FUWU'nun yapay zekâ ev asistanının işareti.
 *
 * Çizgi film yüzü yerine sade, teknolojik bir işaret: lacivert daire içinde beyaz yapay zekâ kıvılcımı ve
 * küçük turuncu kıvılcım. 20 px'te bile okunur; renkler yalnızca marka değişkenlerinden gelir.
 */
export function FuwiMascot({ className, title = "Fuwi", decorative = false }: { className?: string; title?: string; decorative?: boolean }) {
  return (
    <svg
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : title}
      className={cn("fuwi-mascot", className)}
      fill="none"
      role={decorative ? undefined : "img"}
      viewBox="0 0 64 64"
      xmlns="http://www.w3.org/2000/svg"
    >
      <circle cx="32" cy="32" r="31" fill="var(--brand-navy)" />
      <path d="M30 15c1.6 10.4 6.9 15.7 17 17-10.1 1.3-15.4 6.6-17 17-1.6-10.4-6.9-15.7-17-17 10.1-1.3 15.4-6.6 17-17Z" fill="#fff" />
      <path className="fuwi-spark" d="M46 11l1.4 3.6L51 16l-3.6 1.4L46 21l-1.4-3.6L41 16l3.6-1.4L46 11Z" fill="var(--brand-orange)" />
    </svg>
  );
}

export const FUWI_NAME = "Fuwi";
export const FUWI_TAGLINE = "FUWU'nun yapay zekâ ev asistanı";
