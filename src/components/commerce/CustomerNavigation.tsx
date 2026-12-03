import Link from "next/link";
import { Bell, ClipboardList, CreditCard, Heart, LayoutGrid, LifeBuoy, MapPin, MessageCircle, Star, UserRound, type LucideIcon } from "lucide-react";
import { LinkPending } from "@/components/ui/LinkPending";

type Item = { id: string; href: string; label: string; icon: LucideIcon; badge?: number };

/** Hesabım menüsü: ikonlu, tek satırda kaydırılabilir; okunmamış mesaj ve değerlendirme bekleyen sayısı rozetle görünür. */
export function CustomerNavigation({ view, unread = 0, pendingReviews = 0 }: { view: string; unread?: number; pendingReviews?: number }) {
  const items: Item[] = [
    { id: "overview", href: "/account", label: "Genel bakış", icon: LayoutGrid },
    { id: "orders", href: "/orders", label: "Siparişlerim", icon: ClipboardList },
    { id: "messages", href: "/account?view=messages", label: "Mesajlarım", icon: MessageCircle, badge: unread },
    { id: "reviews", href: "/account?view=reviews", label: "Değerlendirmelerim", icon: Star, badge: pendingReviews },
    { id: "favorites", href: "/account?view=favorites", label: "Favori ustalarım", icon: Heart },
    { id: "addresses", href: "/account?view=addresses", label: "Adreslerim", icon: MapPin },
    { id: "notifications", href: "/account/notifications", label: "Bildirimler", icon: Bell },
    { id: "payments", href: "/account?view=payments", label: "Ödeme", icon: CreditCard },
    { id: "settings", href: "/account?view=settings", label: "Hesap bilgilerim", icon: UserRound },
    { id: "support", href: "/account?view=support", label: "Destek", icon: LifeBuoy },
  ];
  const current = ["upcoming", "active", "history"].includes(view) ? "overview" : view;
  return (
    <nav className="account-menu" aria-label="Hesabım menüsü">
      {items.map(item => (
        <Link href={item.href} key={item.id} aria-current={current === item.id ? "page" : undefined} className="account-menu-link">
          <item.icon aria-hidden size={18} />
          <span>{item.label}</span>
          {item.badge ? <span className="account-menu-badge" aria-label={`${item.badge} yeni`}>{item.badge > 99 ? "99+" : item.badge}</span> : null}
          <LinkPending />
        </Link>
      ))}
    </nav>
  );
}
