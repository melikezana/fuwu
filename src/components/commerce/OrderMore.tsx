import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";

/** İkincil bilgiler (hazırlık, ipuçları, geçmiş) varsayılan olarak kapalı durur; ekran yalnızca o anki eylemi gösterir. */
export function OrderMore({ title, hint, children, open }: { title: string; hint?: string; children: ReactNode; open?: boolean }) {
  return <details className="commerce-panel order-more" open={open}>
    <summary><span>{title}{hint && <small>{hint}</small>}</span><ChevronDown size={18} aria-hidden /></summary>
    <div className="order-more-body">{children}</div>
  </details>;
}
