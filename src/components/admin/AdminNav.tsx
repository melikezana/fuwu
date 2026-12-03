import Link from "next/link";
import {
  Bell,
  ClipboardList,
  CreditCard,
  FileCheck,
  FileText,
  LayoutDashboard,
  LifeBuoy,
  LineChart,
  ScrollText,
  Settings,
  ShieldAlert,
  Star,
  Tags,
  TrendingUp,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";
import { getServerAuthContext } from "@/services/auth/server";
import { cn } from "@/lib/utils";

/** Admin iş kuyruğu sayıları (admin_work_queue). */
export type AdminWorkQueue = {
  applications: number; documents: number; publication: number; disputes: number; overdue: number; awaiting_confirmation: number;
  refunds: number; support: number; orders_today: number; gmv_today_minor: number; active_now: number; generated_at: string;
};

export async function readAdminWorkQueue(): Promise<AdminWorkQueue | null> {
  try {
    const { supabase } = await getServerAuthContext();
    if (!supabase) return null;
    const { data, error } = await supabase.rpc("admin_work_queue");
    if (error || !data || typeof data !== "object" || Array.isArray(data)) return null;
    const raw = data as Record<string, unknown>;
    const n = (key: string) => (Number.isFinite(Number(raw[key])) ? Number(raw[key]) : 0);
    return {
      applications: n("applications"), documents: n("documents"), publication: n("publication"), disputes: n("disputes"), overdue: n("overdue"),
      awaiting_confirmation: n("awaiting_confirmation"), refunds: n("refunds"), support: n("support"), orders_today: n("orders_today"),
      gmv_today_minor: n("gmv_today_minor"), active_now: n("active_now"), generated_at: String(raw.generated_at ?? ""),
    };
  } catch {
    return null;
  }
}

type Item = { key: string; href: string; label: string; icon: LucideIcon; badge?: (q: AdminWorkQueue) => number };
// Pazar yeri yönetiminin beş alanı: operasyon, usta ağı, müşteri, finans, sistem (react-admin / Refine menü düzeni gibi gruplu).
const groups: { label: string; items: Item[] }[] = [
  { label: "Operasyon", items: [
    { key: "dashboard", href: "/admin", label: "Pano", icon: LayoutDashboard },
    { key: "marketplace", href: "/admin/marketplace", label: "Siparişler", icon: CreditCard, badge: q => q.disputes + q.overdue + q.refunds },
    { key: "support", href: "/admin/support", label: "Destek", icon: LifeBuoy, badge: q => q.support },
  ] },
  { label: "Usta ağı", items: [
    { key: "applications", href: "/admin/provider-applications?status=pending", label: "Başvurular", icon: ClipboardList, badge: q => q.applications },
    { key: "verifications", href: "/admin/verifications", label: "Belgeler", icon: FileCheck, badge: q => q.documents },
    { key: "providers", href: "/admin/providers", label: "Ustalar", icon: Users, badge: q => q.publication },
    { key: "reviews", href: "/admin/reviews", label: "Yorumlar", icon: Star },
  ] },
  { label: "Müşteri", items: [
    { key: "users", href: "/admin/users", label: "Kullanıcılar", icon: UserCog },
    { key: "interest", href: "/admin/interest", label: "Müşteri ilgisi", icon: TrendingUp },
    { key: "notifications", href: "/admin/notifications", label: "Bildirimler", icon: Bell },
  ] },
  { label: "Finans", items: [
    { key: "revenue", href: "/admin/revenue", label: "Gelir", icon: LineChart },
    { key: "payments", href: "/admin/payments", label: "Önceki ödemeler", icon: CreditCard },
    { key: "investor", href: "/admin/investor", label: "Yatırımcı", icon: TrendingUp },
  ] },
  { label: "Sistem", items: [
    { key: "catalog", href: "/admin/catalog", label: "Katalog", icon: Tags },
    { key: "health", href: "/admin/marketplace?view=health", label: "Sistem sağlığı", icon: ShieldAlert },
    { key: "audit", href: "/admin/audit", label: "Denetim", icon: ScrollText },
    { key: "setup", href: "/admin/setup", label: "Kurulum", icon: ClipboardList },
    { key: "requests", href: "/admin/service-requests", label: "Önceki talepler", icon: FileText },
    { key: "settings", href: "/admin/settings", label: "Ayarlar", icon: Settings },
  ] },
];

export function AdminNavView({ active, queue }: { active: string; queue: AdminWorkQueue | null }) {
  return (
    <nav className="admin-nav" aria-label="Admin menüsü">
      {groups.map(group => (
        <div className="admin-nav-group" key={group.label} role="group" aria-label={group.label}>
          <span className="admin-nav-label">{group.label}</span>
          <div className="admin-nav-items">
            {group.items.map(item => {
              const count = queue && item.badge ? item.badge(queue) : 0;
              const isActive = active === item.key;
              return (
                <Link aria-current={isActive ? "page" : undefined} className={cn("admin-nav-link", isActive && "is-active")} href={item.href} key={item.key}>
                  <item.icon aria-hidden size={16} />
                  <span>{item.label}</span>
                  {count > 0 ? <span className="admin-nav-badge" aria-label={`${count} bekleyen iş`}>{count > 99 ? "99+" : count}</span> : null}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

/** Her admin sayfasında görünen, bekleyen iş sayılarıyla rozetli gruplu menü. */
export async function AdminNav({ active }: { active: string }) {
  return <AdminNavView active={active} queue={await readAdminWorkQueue()} />;
}
