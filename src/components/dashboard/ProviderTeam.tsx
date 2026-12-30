"use client";
import { useEffect, useState } from "react";
import { Copy, MessageCircle, ScanFace, Trash2, UserPlus, UsersRound } from "lucide-react";

type Role = "usta" | "cirak" | "yardimci";
type Member = { id: string; name: string; status: "invited" | "active"; joined_at: string | null; invite_expires_at: string | null; expired: boolean; devices: number; role: Role; adultAttested: boolean; qualifiedCategories: string[] };
const roleLabels: Record<Role, string> = { usta: "Usta", cirak: "Çırak", yardimci: "Yardımcı personel" };
// Yetkinlik işaretlenebilen kategoriler (slug = service_categories.slug). Elektrik, tesisat ve klima/beyaz eşya tehlikeli iş: işaret yoksa kimse tek başına gönderilemez.
const QUAL_CATEGORIES: { slug: string; label: string; hazardous?: boolean }[] = [
  { slug: "elektrik-hizmeti", label: "Elektrik", hazardous: true }, { slug: "tesisat", label: "Tesisat / kombi", hazardous: true }, { slug: "klima-beyaz-esya", label: "Klima & beyaz eşya", hazardous: true },
  { slug: "temizlik", label: "Temizlik" }, { slug: "hali-yikama", label: "Halı yıkama" }, { slug: "cilingir", label: "Çilingir" }, { slug: "mobilya-montaj", label: "Mobilya montaj" },
  { slug: "boya-badana", label: "Boya badana" }, { slug: "nakliye-yardimi", label: "Nakliye" }, { slug: "bahce-bakimi", label: "Bahçe" }, { slug: "havuz-bakimi", label: "Havuz" },
];
type Invite = { id: string; link: string; expires_at: string; provider: string };

// Usta ekibi (çırak / kalfa): usta davet bağlantısı gönderir, kişi kendi FUWU hesabıyla katılır ve kendi telefonunda
// Face ID kaydeder. Sonra usta siparişte "Bu işe kim gidecek?" diye seçer; müşteri gelecek kişinin adını görür.
export function ProviderTeam() {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [name, setName] = useState("");
  const [invite, setInvite] = useState<Invite | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/provider/team", { cache: "no-store" }).then(r => r.json()).then(data => {
      if (alive) setMembers(data?.role === "owner" && Array.isArray(data.members) ? data.members : []);
    }).catch(() => { if (alive) setMembers([]); });
    return () => { alive = false; };
  }, []);

  async function post(body: object) {
    const response = await fetch("/api/provider/team", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "İşlem tamamlanamadı.");
    return data;
  }

  async function add(event: React.FormEvent) {
    event.preventDefault();
    if (busy || name.trim().length < 2) return;
    setBusy(true); setMessage(null);
    try {
      const data = await post({ action: "invite", name: name.trim() });
      setInvite(data.invite as Invite);
      setMembers(list => [...(list ?? []), { id: data.invite.id, name: name.trim(), status: "invited", joined_at: null, invite_expires_at: data.invite.expires_at, expired: false, devices: 0, role: "usta", adultAttested: false, qualifiedCategories: [] }]);
      setName("");
    } catch (error) { setMessage({ tone: "error", text: error instanceof Error ? error.message : "Davet oluşturulamadı." }); } finally { setBusy(false); }
  }

  async function setRole(member: Member, role: Role, qualifiedCategories: string[]) {
    setBusy(true); setMessage(null);
    try {
      const data = await post({ action: "role", id: member.id, role, qualifiedCategories }) as { members?: Member[] };
      if (data.members) setMembers(data.members);
      setMessage({ tone: "ok", text: `${member.name}: ${roleLabels[role]}${qualifiedCategories.length ? ` · yetkin: ${qualifiedCategories.length} kategori` : ""}.` });
    } catch (e) { setMessage({ tone: "error", text: e instanceof Error ? e.message : "Kaydedilemedi." }); } finally { setBusy(false); }
  }
  async function remove(member: Member) {
    if (busy || !window.confirm(`${member.name} ekipten çıkarılsın mı? Telefonu ve başlamamış işlerdeki ataması kaldırılır.`)) return;
    setBusy(true); setMessage(null);
    try { await post({ action: "remove", id: member.id }); setMembers(list => (list ?? []).filter(m => m.id !== member.id)); setMessage({ tone: "ok", text: `${member.name} ekipten çıkarıldı.` }); }
    catch (error) { setMessage({ tone: "error", text: error instanceof Error ? error.message : "Çıkarılamadı." }); } finally { setBusy(false); }
  }

  async function copy() {
    if (!invite) return;
    try { await navigator.clipboard.writeText(invite.link); setMessage({ tone: "ok", text: "Davet bağlantısı kopyalandı." }); }
    catch { setMessage({ tone: "error", text: "Kopyalanamadı. Bağlantıyı elle seçip kopyala." }); }
  }

  const whatsapp = invite ? `https://wa.me/?text=${encodeURIComponent(`${invite.provider} seni FUWU ekibine ekledi. Katılmak ve Face ID'ni kaydetmek için: ${invite.link}`)}` : "";

  return (
    <section id="ekip" className="premium-card p-5 sm:p-6" aria-labelledby="team-title">
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[var(--brand-navy)] text-white"><UsersRound size={22} aria-hidden /></span>
        <div>
          <h2 id="team-title" className="text-lg font-bold">Ekibim (çırak / kalfa)</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">Ekibindekileri ekle; her biri kendi FUWU hesabıyla katılır ve kendi telefonunda Face ID kaydeder. Bir işi birine atadığında müşteri gelecek kişinin adını görür, işe başlarken yalnızca o kişinin yüzü kabul edilir. Ekip üyeleri ücret ve hak edişini göremez.</p>
        </div>
      </div>

      <ul className="mt-5 grid gap-2" aria-live="polite">
        {members === null ? <li className="text-sm text-[var(--muted)]">Ekip yükleniyor…</li>
          : members.length === 0 ? <li className="rounded-2xl bg-[var(--brand-navy-soft)] p-4 text-sm">Henüz ekibinde kimse yok.</li>
          : members.map(member => (
            <li key={member.id} className="rounded-2xl border border-[var(--border)] p-3">
              <div className="flex items-center gap-3">
              <UsersRound size={20} aria-hidden className="shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{member.name}</p>
                <p className="text-xs text-[var(--muted)]">{member.status === "invited" ? (member.expired ? "Davetin süresi doldu · yeniden davet et" : "Davet gönderildi · katılması bekleniyor") : member.devices > 0 ? <><ScanFace size={12} aria-hidden className="inline" /> Face ID hazır</> : "Katıldı · Face ID kaydı bekleniyor"}</p>
              </div>
              <button type="button" className="commerce-secondary" disabled={busy} onClick={() => remove(member)} aria-label={`${member.name} kişisini ekipten çıkar`}><Trash2 size={16} aria-hidden /> Çıkar</button>
              </div>
              <div className="team-role-row">
                <label className="text-xs">Rol <select value={member.role} disabled={busy} aria-label={`${member.name} rolü`} onChange={e => void setRole(member, e.target.value as Role, member.qualifiedCategories)}>{(Object.keys(roleLabels) as Role[]).map(r => <option key={r} value={r}>{roleLabels[r]}</option>)}</select></label>
                <span className="text-xs text-[var(--muted)]">{member.adultAttested ? "18+ beyanı var" : "18+ beyanı yok · tek başına gidemez"}</span>
              </div>
              <div className="team-qual" role="group" aria-label={`${member.name} yetkin olduğu işler`}>
                {QUAL_CATEGORIES.map(c => <label key={c.slug}><input type="checkbox" disabled={busy} checked={member.qualifiedCategories.includes(c.slug)} onChange={e => void setRole(member, member.role, e.target.checked ? [...member.qualifiedCategories, c.slug] : member.qualifiedCategories.filter(x => x !== c.slug))} /> {c.label}{c.hazardous ? " ⚠" : ""}</label>)}
              </div>
            </li>
          ))}
      </ul>

      <form onSubmit={add} className="mt-5 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <label className="commerce-field">Ekibe eklenecek kişinin adı<input value={name} onChange={e => setName(e.target.value.slice(0, 60))} placeholder="Örn. Ahmet Yılmaz" minLength={2} maxLength={60} required autoComplete="off" /></label>
        <button type="submit" className="commerce-button" disabled={busy || name.trim().length < 2}><UserPlus size={18} aria-hidden /> Davet bağlantısı oluştur</button>
      </form>

      {invite && (
        <div className="mt-4 grid gap-2 rounded-2xl border border-[var(--border)] p-4" role="status">
          <p className="text-sm font-semibold">Bu bağlantıyı yalnızca eklediğin kişiye gönder. 72 saat geçerli ve tek kullanımlık.</p>
          <input readOnly value={invite.link} aria-label="Davet bağlantısı" onFocus={e => e.currentTarget.select()} className="min-h-12 rounded-xl border border-[var(--border)] px-3 text-sm" />
          <div className="flex flex-wrap gap-2">
            <a className="commerce-button" href={whatsapp} target="_blank" rel="noopener noreferrer"><MessageCircle size={17} aria-hidden /> WhatsApp ile gönder<span className="sr-only"> (yeni sekme)</span></a>
            <button type="button" className="commerce-secondary" onClick={copy}><Copy size={16} aria-hidden /> Kopyala</button>
          </div>
        </div>
      )}
      {message && <p role={message.tone === "error" ? "alert" : "status"} className={`mt-3 ${message.tone === "error" ? "commerce-error" : "commerce-notice"}`}>{message.text}</p>}
    </section>
  );
}
