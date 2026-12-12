import Link from "next/link";
import { ArrowUpRight, CalendarDays, FileCheck2, MapPin, ShieldCheck, Store, UserRound } from "lucide-react";
import { assessPartnerReadiness, type PartnerReadiness } from "@/lib/providers/readiness";
export function PartnerOverview({ readiness: r }: { readiness: PartnerReadiness | null }) {
 if (!r) return <section className="commerce-panel" role="alert"><h2>Hesap hazırlığı okunamadı.</h2><p>Profil, yayın ve doğrulama durumu şu anda bilinmiyor. Bağlantı ve kurulum kontrol edilmeli.</p><Link className="commerce-button" href="/provider-dashboard/profile">Profilimi görüntüle</Link></section>;
 const state = assessPartnerReadiness(r);
 const next = state.missing.some(field => !["Hizmetler", "Çalışma takvimi"].includes(field)) ? ["/provider-dashboard/profile", "Profilimi tamamla"] : r.service_count === 0 ? ["/provider-dashboard/store", "İlk hizmetimi ekle"] : r.calendar_days === 0 ? ["/provider-dashboard/calendar", "Takvimimi düzenle"] : ["/provider-dashboard/store", "Hizmetlerimi yönet"];
 const cards = [
  { icon: UserRound, title: "Profil Tamamlama", value: `%${state.completion}`, help: state.missing.length ? `Eksikler: ${state.missing.join(", ")}.` : "Profil bilgilerin tamamlandı.", href: "/provider-dashboard/profile", cta: "Profilimi düzenle" },
  { icon: FileCheck2, title: "Belge Doğrulama", value: state.verified ? "Doğrulandı" : "İnceleme bekliyor", help: `Kimlik: ${r.identity_verified ? "doğrulandı" : "incelenecek"}. Telefon: ${r.phone_verified ? "doğrulandı" : "incelenecek"}.`, href: "/provider-dashboard/documents", cta: r.has_document ? "Belgelerimi gör" : "Belgelerimi yükle" },
  { icon: Store, title: "Hizmetlerim", value: `${r.service_count} hizmet`, help: "Hizmetlerini seç, fiyatını ve kapsamını düzenle.", href: "/provider-dashboard/store", cta: r.service_count ? "Hizmetlerimi yönet" : "İlk hizmetimi ekle" },
  { icon: MapPin, title: "Çalışma Bölgelerim", value: r.districts.length ? `${r.districts.length} ilçe` : "İlçe seç", help: r.districts.length ? r.districts.join(" · ") : "Hizmet vereceğin ilçeleri belirle.", href: "/provider-dashboard/store#regions", cta: "Bölgelerimi düzenle" },
  { icon: CalendarDays, title: "Takvimim", value: r.calendar_days ? `${r.calendar_days} gün hazır` : "Saatlerini belirle", help: "Haftalık çalışma saatlerin ve izin günlerin.", href: "/provider-dashboard/calendar", cta: "Takvimimi düzenle" },
 ] as const;
 return <>
  <section className="partner-banner"><ShieldCheck size={25} className="shrink-0" aria-hidden /><div><h2>{!r.active ? "Hesabın pasif" : r.published ? "Profilin yayında." : r.status === "changes_requested" ? "Profilinde düzeltme gerekiyor" : r.status === "hidden" ? "Profilin yayından kaldırıldı" : "Mağazanı açılışa hazırla"}</h2><p>{state.lifecycle} · {state.remainingSteps > 0 ? (r.published ? `Tamamlaman gereken ${state.remainingSteps} adım var.` : `Yayına hazır olmak için ${state.remainingSteps} adım kaldı.`) : "Hazırlık adımların tamam."}</p><Link className="commerce-button" href={next[0]}>{next[1]}</Link></div></section>
  <div className="partner-grid">{cards.map(card => <section className="partner-card" key={card.title}><h2><card.icon size={20} aria-hidden /> {card.title}</h2><strong>{card.value}</strong>{card.title === "Profil Tamamlama" && <progress value={state.completion} max={100} aria-label="Profil tamamlama" />}<p>{card.help}</p><Link href={card.href}>{card.cta}<ArrowUpRight size={18} aria-hidden /></Link></section>)}</div>
 </>;
}
