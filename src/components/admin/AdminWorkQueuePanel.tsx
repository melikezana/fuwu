import Link from "next/link";
import { AlertTriangle, ArrowRight, CheckCircle2, ClipboardList, Clock3, FileCheck, LifeBuoy, RotateCcw, Scale, UserCheck } from "lucide-react";
import { money } from "@/lib/commerce/display";
import type { AdminWorkQueue } from "@/components/admin/AdminNav";

type Task = { key: keyof AdminWorkQueue; label: string; hint: string; href: string; icon: typeof Scale; urgent?: boolean };
// "Şimdi neyle ilgilenmeliyim?" — kuyruklar aciliyet sırasıyla; her kart tek tıkla ilgili listeye götürür.
const tasks: Task[] = [
  { key: "disputes", label: "Uyuşmazlık", hint: "Müşteri sorun bildirdi; yazışma ve zaman çizelgesiyle karar ver.", href: "/admin/marketplace?view=disputes", icon: Scale, urgent: true },
  { key: "overdue", label: "Geciken iş", hint: "Bitiş saati geçti, iş kapanmadı. Ustayı ve müşteriyi ara.", href: "/admin/marketplace?view=overdue", icon: Clock3, urgent: true },
  { key: "awaiting_confirmation", label: "Onay bekleyen iş (24 sa+)", hint: "Usta işi bitirdi, müşteri 24 saattir onaylamadı.", href: "/admin/marketplace?view=orders&status=IN_PROGRESS", icon: AlertTriangle, urgent: true },
  { key: "refunds", label: "İade bekleyen", hint: "Ödeme kuruluşu iadesini doğrula.", href: "/admin/marketplace?view=refunds", icon: RotateCcw },
  { key: "support", label: "Yeni destek mesajı", hint: "Yanıt bekleyen müşteri ve usta mesajları.", href: "/admin/support?status=new", icon: LifeBuoy },
  { key: "applications", label: "Usta başvurusu", hint: "Yeni başvuruları incele, uygunları onayla.", href: "/admin/provider-applications?status=pending", icon: ClipboardList },
  { key: "documents", label: "Belge incelemesi", hint: "Kimlik, MYK ve diğer belgeler karar bekliyor.", href: "/admin/verifications", icon: FileCheck },
  { key: "publication", label: "Yayın incelemesi", hint: "Profili güncellenen ustalar yeniden yayına hazır.", href: "/admin/providers?filter=pending", icon: UserCheck },
];

export function AdminWorkQueuePanel({ queue }: { queue: AdminWorkQueue | null }) {
  if (!queue) return <section className="commerce-panel admin-queue" role="alert"><h2>İş kuyruğu okunamadı</h2><p className="commerce-help">Bekleyen iş sayıları şu an alınamıyor. Veritabanı bağlantısını ve son migration&apos;ları kontrol et.</p></section>;
  const open = tasks.map(task => ({ ...task, count: Number(queue[task.key]) || 0 })).sort((a, b) => Number(Boolean(b.urgent) && b.count > 0) - Number(Boolean(a.urgent) && a.count > 0) || b.count - a.count);
  const total = open.reduce((sum, task) => sum + task.count, 0);
  return (
    <section className="admin-queue" aria-labelledby="admin-queue-title">
      <header className="admin-queue-head">
        <div>
          <h2 id="admin-queue-title">{total ? `Bugün ilgilenmen gereken ${total} iş var` : "Kuyruk temiz"}</h2>
          <p className="commerce-help">{total ? "Önce kırmızı kartlar: müşteri ve usta bekliyor." : "Bekleyen başvuru, belge, uyuşmazlık ya da geciken iş yok."}</p>
        </div>
        <dl className="admin-today">
          <div><dt>Bugünkü sipariş</dt><dd>{queue.orders_today}</dd></div>
          <div><dt>Bugün çevrim içi tahsilat</dt><dd>{money(queue.gmv_today_minor)}</dd></div>
          <div><dt>Şu an sahada</dt><dd>{queue.active_now}</dd></div>
        </dl>
      </header>
      <ul className="admin-queue-grid">
        {open.map(task => (
          <li key={task.key} className={task.count ? (task.urgent ? "is-urgent" : "is-open") : "is-clear"}>
            <Link href={task.href}>
              <span className="admin-queue-icon" aria-hidden>{task.count ? <task.icon size={18} /> : <CheckCircle2 size={18} />}</span>
              <span className="admin-queue-count">{task.count}</span>
              <span className="admin-queue-label">{task.label}</span>
              <span className="admin-queue-hint">{task.count ? task.hint : "Temiz"}</span>
              <span className="admin-queue-go">Aç <ArrowRight aria-hidden size={14} /></span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
