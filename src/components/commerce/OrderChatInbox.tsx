import Link from "next/link";
import { MessageCircle } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";

type InboxRow = { order_id: string; service_name: string; starts_at: string; status: string; side: "customer" | "provider"; other_name: string; open: boolean; last_body: string | null; last_at: string | null; last_side: string | null; unread: number };

const when = (value: string) => new Date(value).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Sipariş içi yazışmalar: son mesaj, okunmamış sayısı ve doğrudan sohbete giden bağlantı. */
export async function OrderChatInbox({ supabase, audience = "provider" }: { supabase: SupabaseClient; audience?: "provider" | "customer" }) {
  const { data, error } = await supabase.rpc("order_chat_inbox");
  if (error) return <section className="commerce-panel" aria-labelledby="order-inbox-title"><h2 id="order-inbox-title">Sipariş mesajları</h2><p className="commerce-error" role="alert">Mesajlar şu an yüklenemedi. Sayfayı yenile.</p></section>;
  const rows = (Array.isArray(data) ? data : []) as InboxRow[];
  const unread = rows.reduce((sum, row) => sum + (row.unread || 0), 0);
  return (
    <section className="commerce-panel order-inbox" aria-labelledby="order-inbox-title">
      <div className="order-inbox-head">
        <h2 id="order-inbox-title"><MessageCircle size={20} aria-hidden /> Sipariş mesajları</h2>
        {unread ? <span className="doc-badge is-orange">{unread} okunmamış</span> : null}
      </div>
      <p className="commerce-help">{audience === "customer" ? "Ustanla sipariş üzerinden yazışırsın; aramalar FUWU numarasıyla yapılır, numaran ustaya görünmez." : "Müşterilerinle sipariş üzerinden yazışırsın; aramalar FUWU numarasıyla yapılır, numaran görünmez."}</p>
      {rows.length ? (
        <ul className="order-inbox-list">
          {rows.map(row => (
            <li key={row.order_id}>
              <Link href={`/orders/${row.order_id}#order-chat`}>
                <span className="order-inbox-top"><strong>{row.service_name}</strong>{row.unread ? <span className="order-inbox-count" aria-label={`${row.unread} okunmamış mesaj`}>{row.unread}</span> : null}</span>
                <span className="order-inbox-meta">{row.other_name} · Randevu {when(row.starts_at)}{row.open ? "" : " · Yazışma kapandı"}</span>
                <span className="order-inbox-last">{row.last_body ? `${row.last_side === row.side ? "Sen: " : ""}${row.last_body}` : "Henüz mesaj yok. İlk mesajı sen yaz."}</span>
                {row.last_at ? <time dateTime={row.last_at}>{when(row.last_at)}</time> : null}
              </Link>
            </li>
          ))}
        </ul>
      ) : <p>{audience === "customer" ? "Şu an açık bir yazışman yok. Siparişin onaylandığında ustanla buradan yazışabilirsin." : "Şu an açık bir sipariş yazışman yok. Bir sipariş onaylandığında müşterinle buradan yazışabilirsin."}</p>}
    </section>
  );
}
