import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { serviceActiveStatuses } from "@/lib/commerce/order-state";
import { buildSecretaryAgenda, type SecretaryOrder, type SecretaryThread } from "@/lib/providers/secretary";
import { getProviderReviews } from "@/services/reviews";
import { FuwiAsk } from "./FuwiAsk";

const REVIEW_WINDOW_MS = 30 * 24 * 60 * 60_000;

/**
 * Usta panelinin en üstündeki sekreter kartı: Fuwi, ustanın kendi sipariş, mesaj ve değerlendirme kayıtlarından
 * "şimdi neye bakmalıyım" sorusunu en fazla dört notla cevaplar. Okuma ustanın kendi oturumuyla yapılır (RLS);
 * hiçbir şey yazılmaz. Siparişler okunamazsa kart hiç görünmez, yanlış "işin yok" demez.
 */
export async function FuwiSecretary({ providerId }: { providerId: string }) {
  const db = await createSupabaseServerClient();
  if (!db) return null;
  const now = new Date().getTime();
  const [orders, inbox, reviews] = await Promise.all([
    db.from("commerce_orders").select("id,service_name,district_name,starts_at,ends_at,status").eq("provider_id", providerId).in("status", serviceActiveStatuses).order("starts_at").limit(30),
    (db as unknown as SupabaseClient).rpc("order_chat_inbox").then(result => result, () => ({ data: null, error: true })),
    getProviderReviews(providerId).catch(() => null),
  ]);
  if (orders.error) return null;
  const threads = (!inbox.error && Array.isArray(inbox.data) ? inbox.data : []).filter((row: { side?: string }) => row.side === "provider") as SecretaryThread[];
  // Yedek (örnek) değerlendirmeler sayılmaz; yalnızca gerçek ve son 30 günün yanıtsız değerlendirmeleri.
  const unansweredReviews = reviews && reviews.source === "supabase"
    ? reviews.reviews.filter(review => !review.providerReply && now - Date.parse(review.createdAt) < REVIEW_WINDOW_MS).length
    : 0;
  const agenda = buildSecretaryAgenda({ now, orders: (orders.data ?? []) as SecretaryOrder[], threads, unansweredReviews });
  const count = agenda.notes.length;
  return (
    <section className="commerce-panel fuwi-secretary" aria-labelledby="fuwi-secretary-title">
      <p className="commerce-eyebrow">SEKRETERİN FUWİ</p>
      <h2 id="fuwi-secretary-title"><Sparkles size={21} aria-hidden /> {agenda.greeting} {count ? `Sana ${count} notum var.` : "Bekleyen işin yok."}</h2>
      {count ? (
        <ol className="fuwi-secretary-list">
          {agenda.notes.map(note => (
            <li key={note.kind} className={note.urgent ? "is-urgent" : undefined}>
              <p>{note.urgent && <span className="doc-badge is-orange">Önce bu</span>} {note.text}</p>
              <Link className={note.urgent ? "commerce-button" : "commerce-secondary"} href={note.href}>{note.cta} <ArrowRight size={17} aria-hidden /></Link>
            </li>
          ))}
        </ol>
      ) : <p className="commerce-help">Yeni sipariş, mesaj ya da değerlendirme gelince ilk burada görürsün.</p>}
      {agenda.hidden > 0 && <p className="commerce-help">{agenda.hidden} not daha var; bunlar bitince sıradakini gösteririm.</p>}
      <FuwiAsk />
    </section>
  );
}
