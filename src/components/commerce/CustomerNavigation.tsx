import Link from "next/link";
import { ClipboardList, Home, LifeBuoy, MapPin, MessageCircle, Star, UserRound, type LucideIcon } from "lucide-react";
import { LinkPending } from "@/components/ui/LinkPending";

type Item = { id: string; href: string; label: string; icon: LucideIcon; badge?: number };

/** Hesabım menüsü: ikonlu, tek satırda kaydırılabilir; okunmamış mesaj ve değerlendirme bekleyen sayısı rozetle görünür. */
export function CustomerNavigation({ view, unread = 0, pendingReviews = 0 }: { view: string; unread?: number; pendingReviews?: number }) {
  // Sade menü: yalnızca sık kullanılanlar. Değerlendirme yalnızca bekleyen varsa görünür; bildirim, favori ve
  // geçmiş değerlendirmeler Hesap sayfasından açılır.
  const items: Item[] = [
    { id: "overview", href: "/account", label: "Siparişlerim", icon: ClipboardList },
    { id: "home", href: "/account?view=home", label: "Evim", icon: Home },
    { id: "messages", href: "/account?view=messages", label: "Mesajlar", icon: MessageCircle, badge: unread },
    ...(pendingReviews > 0 ? [{ id: "reviews", href: "/account?view=reviews", label: "Değerlendir", icon: Star, badge: pendingReviews }] : []),
    { id: "addresses", href: "/account?view=addresses", label: "Adresler", icon: MapPin },
    { id: "settings", href: "/account?view=settings", label: "Hesap", icon: UserRound },
    { id: "support", href: "/account?view=support", label: "Destek", icon: LifeBuoy },
  ];
  const current = ["upcoming", "active", "history"].includes(view) ? "overview" : ["favorites", "payments", "reviews"].includes(view) && !(view === "reviews" && pendingReviews > 0) ? "settings" : view;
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
