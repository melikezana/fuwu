import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AlertTriangle, BookOpen, Coins, MessageSquareWarning, ShieldAlert, Sparkles, ThumbsDown } from "lucide-react";
import { AdminCardGrid, AdminPageShell, AdminSummaryCard, AdminTableWrap } from "@/components/admin/AdminUI";
import { AdminAccessGate } from "@/components/admin/AdminAccessGate";
import { assistantCategories } from "@/lib/ai/assistant-schema";
import { buildLoginRedirectUrl } from "@/lib/constants/navigation";
import { getAdminAccess } from "@/services/admin";
import { getAiIntelligence } from "@/services/admin/ai-intelligence";
import { getTrustIntelligence } from "@/services/admin/trust-intelligence";
import { riskKindLabel } from "@/lib/trust/risk-signals";
import { flagLabel, themeLabel } from "@/lib/ai/review-analysis";
import { reviewFeedbackAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Yapay Zekâ | Admin", description: "Fuwi kullanım, maliyet, memnuniyet ve inceleme kuyruğu." };

const categoryLabel: Record<string, string> = {
  electric: "Elektrik", plumbing: "Tesisat", white_goods: "Klima & beyaz eşya", locksmith: "Çilingir", cleaning: "Temizlik", painting: "Boya",
  furniture: "Mobilya", moving: "Nakliye", pool_garden: "Havuz & bahçe", renovation: "Tadilat", unknown: "Belirsiz / platform",
};
const reasonLabel: Record<string, string> = { yanlis_kategori: "Yanlış hizmet", eksik_bilgi: "Eksik kaldı", yanlis_bilgi: "Yanlış bilgi", guvenlik: "Güvenlik", anlasilmaz: "Anlaşılmadı", diger: "Diğer" };
const pct = (part: number, total: number) => (total ? `${Math.round((part / total) * 100)}%` : "—");
const usd = (micro: number | null) => (micro == null ? "fiyat girilmedi" : `$${(micro / 1_000_000).toFixed(2)}`);

export default async function AdminAiPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const access = await getAdminAccess();
  if (!access.ok && access.reason === "missing-session") redirect(buildLoginRedirectUrl("/admin/ai"));
  if (!access.ok) return <AdminAccessGate access={access} />;
  const params = await searchParams;
  const days = params.days === "7" ? 7 : params.days === "90" ? 90 : 30;
  const [{ usage, feedback, queue, latency, knowledge, promptVersion }, trust] = await Promise.all([getAiIntelligence(days), getTrustIntelligence(days)]);
  const satisfaction = feedback ? pct(feedback.up, feedback.total) : "—";

  return (
    <AdminAccessGate access={access}>
      <AdminPageShell active="ai" breadcrumbLabel="Yapay Zekâ" title="Yapay Zekâ (Fuwi)" description="Kullanım, maliyet, memnuniyet ve düzeltme kuyruğu. Bu sayfada kullanıcı mesajı yoktur; yalnızca sınıflandırma verisi.">
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
          {[7, 30, 90].map(d => <a key={d} href={`/admin/ai?days=${d}`} className={`rounded-full border px-3 py-1 ${d === days ? "border-[var(--brand-navy)] bg-[var(--brand-navy)] text-white" : "border-[var(--border)] bg-white"}`}>Son {d} gün</a>)}
          <span className="ml-auto text-[var(--muted)]">İstem sürümü <code>{promptVersion}</code> · Bilgi tabanı {knowledge.categories} kategori / {knowledge.faults} arıza kaydı / {knowledge.sources} kaynak (sürüm {knowledge.version})</span>
        </div>

        <AdminCardGrid>
          <AdminSummaryCard href="/admin/ai" icon={Sparkles} label="Model çağrısı" value={usage ? String(usage.calls) : "—"} />
          <AdminSummaryCard href="/admin/ai" icon={Coins} label="Tahmini maliyet" value={usage ? usd(usage.cost_micro_usd) : "—"} />
          <AdminSummaryCard href="/admin/ai" icon={ThumbsDown} label="Memnuniyet (👍 oranı)" value={feedback && feedback.total ? satisfaction : "henüz oy yok"} />
          <AdminSummaryCard href="/admin/ai#kuyruk" icon={MessageSquareWarning} label="İnceleme bekleyen" value={feedback ? String(feedback.pendingReview) : "—"} />
          <AdminSummaryCard href="/admin/orders" icon={AlertTriangle} label="Kritik risk tespiti" value={feedback ? String(feedback.criticalAnalyses) : "—"} />
          <AdminSummaryCard href="/admin/orders" icon={BookOpen} label="İşaretli ek iş (Fuwi)" value={feedback ? String(feedback.flaggedExtras) : "—"} />
          <AdminSummaryCard href="/admin/ai#guven" icon={ShieldAlert} label="Yüksek risk sinyali" value={trust ? String(trust.risk.high) : "—"} />
        </AdminCardGrid>

        <section className="mt-8 grid gap-6 lg:grid-cols-2">
          <div className="rounded-lg border border-[var(--border)] bg-white p-5 shadow-[var(--shadow-card)]">
            <h2 className="text-base font-semibold text-[var(--brand-navy)]">Kategori bazında memnuniyet</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">“Yaramadı” oranı yüksek kategori = bilgi tabanı ya da kategori tespiti zayıf. Önce buraya bakılır.</p>
            <AdminTableWrap>
              <table className="w-full text-sm"><thead><tr className="text-left text-[var(--muted)]"><th className="py-2">Kategori</th><th>Oy</th><th>Yaramadı</th></tr></thead>
                <tbody>{feedback?.byCategory.length ? feedback.byCategory.map(row => <tr key={row.category} className="border-t border-[var(--border)]"><td className="py-2">{categoryLabel[row.category] ?? row.category}</td><td>{row.total}</td><td>{pct(row.down, row.total)}</td></tr>) : <tr><td colSpan={3} className="py-3 text-[var(--muted)]">Henüz geri bildirim yok.</td></tr>}</tbody></table>
            </AdminTableWrap>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-white p-5 shadow-[var(--shadow-card)]">
            <h2 className="text-base font-semibold text-[var(--brand-navy)]">Neden yaramadı?</h2>
            <ul className="mt-3 space-y-2 text-sm">{feedback?.reasons.length ? feedback.reasons.map(r => <li key={r.reason} className="flex justify-between border-b border-[var(--border)] pb-2"><span>{reasonLabel[r.reason] ?? r.reason}</span><b>{r.n}</b></li>) : <li className="text-[var(--muted)]">Henüz sebep yok.</li>}</ul>
            {feedback && feedback.degradedDown > 0 && <p className="mt-3 text-sm text-[var(--muted)]">{feedback.degradedDown} olumsuz oy, yapay zekâ erişilemezken verilen kural tabanlı cevaba ait.</p>}
            <h3 className="mt-5 text-sm font-semibold text-[var(--brand-navy)]">Sürüm karşılaştırması</h3>
            <ul className="mt-2 space-y-1 text-sm">{feedback?.byVersion.map(v => <li key={v.version} className="flex justify-between"><code>{v.version}</code><span>{v.total} oy · {pct(v.down, v.total)} yaramadı</span></li>)}</ul>
          </div>
        </section>

        <section className="mt-8 rounded-lg border border-[var(--border)] bg-white p-5 shadow-[var(--shadow-card)]">
          <h2 className="text-base font-semibold text-[var(--brand-navy)]">Kullanım ve maliyet</h2>
          <div className="mt-3 grid gap-4 text-sm md:grid-cols-2">
            <div>
              <p className="text-[var(--muted)]">Özellik bazında çağrı</p>
              <ul className="mt-2 space-y-1">{feedback?.usageByFeature.length ? feedback.usageByFeature.map(f => <li key={f.feature} className="flex justify-between border-b border-[var(--border)] pb-1"><span>{f.feature}</span><span>{f.calls} çağrı · {Intl.NumberFormat("tr-TR").format(f.tokens)} jeton</span></li>) : <li className="text-[var(--muted)]">Kayıt yok.</li>}</ul>
            </div>
            <div>
              <p className="text-[var(--muted)]">Model bazında</p>
              <ul className="mt-2 space-y-1">{usage?.by_model.map(m => <li key={m.model} className="flex justify-between border-b border-[var(--border)] pb-1"><code>{m.model}</code><span>{m.calls} çağrı · {Intl.NumberFormat("tr-TR").format(m.tokens)} jeton</span></li>)}</ul>
              {usage && !usage.priced && <p className="mt-2 text-[var(--muted)]">Maliyet için Ayarlar › <code>ai_model_prices</code> girilmeli (USD / 1M jeton).</p>}
              {latency && <p className="mt-2 text-[var(--muted)]">Gecikme p50 {latency.p50Ms == null ? "—" : `${latency.p50Ms} ms`} · p95 {latency.p95Ms == null ? "—" : `${latency.p95Ms} ms`} · hata {latency.calls ? pct(latency.errors, latency.calls) : "—"} ({latency.errors}) · kural katmanına düşüş {latency.fallbacks}{latency.byError.length ? ` · en sık: ${latency.byError.slice(0, 3).map(e => `${e.code} ×${e.n}`).join(", ")}` : ""}</p>}
              {usage && <p className="mt-2 text-[var(--muted)]">Önbellekten okunan girdi: {Intl.NumberFormat("tr-TR").format(usage.cached_input_tokens)} jeton ({pct(usage.cached_input_tokens, usage.input_tokens)} tasarruf).</p>}
            </div>
          </div>
        </section>

        <section id="guven" className="mt-8 rounded-lg border border-[var(--border)] bg-white p-5 shadow-[var(--shadow-card)]">
          <h2 className="text-base font-semibold text-[var(--brand-navy)]">Güven sinyalleri (kural tabanlı)</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">Sahte hesap, şüpheli iptal, anında “iş bitti”, ek ücret şişirme ve siparişsiz yorum kuralları. Otomatik yaptırım yok; karar senin.</p>
          {!trust ? <p className="mt-3 text-sm text-[var(--muted)]">Veri yok (RPC okunamadı).</p> : trust.signals.length === 0 ? <p className="mt-3 text-sm text-[var(--muted)]">Son {days} günde sinyal yok.</p> : (
            <AdminTableWrap>
              <table className="min-w-full text-sm">
                <thead><tr className="text-left text-[var(--muted)]"><th className="py-2 pr-3">Seviye</th><th className="py-2 pr-3">Kural</th><th className="py-2 pr-3">Konu</th><th className="py-2">Neden</th></tr></thead>
                <tbody>{trust.signals.slice(0, 50).map(s => (
                  <tr key={`${s.kind}-${s.subject.id}`} className="border-t border-[var(--border)] align-top">
                    <td className="py-2 pr-3"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${s.severity === "high" ? "bg-red-50 text-red-700" : s.severity === "medium" ? "bg-[var(--brand-orange-soft)] text-[var(--brand-orange-dark)]" : "bg-[var(--surface)] text-[var(--muted)]"}`}>{s.severity === "high" ? "Yüksek" : s.severity === "medium" ? "Orta" : "Düşük"}</span></td>
                    <td className="py-2 pr-3">{riskKindLabel[s.kind] ?? s.kind}</td>
                    <td className="py-2 pr-3"><code className="text-xs">{s.subject.type} {s.subject.id.slice(0, 8)}</code></td>
                    <td className="py-2">{s.reason}</td>
                  </tr>
                ))}</tbody>
              </table>
            </AdminTableWrap>
          )}
          {trust && (
            <div className="mt-5 grid gap-4 text-sm md:grid-cols-2">
              <div>
                <p className="font-semibold">Yorum analizi (son {trust.reviews.summary.total} yorum)</p>
                <p className="mt-1 text-[var(--muted)]">Olumlu {trust.reviews.summary.positive} · Olumsuz {trust.reviews.summary.negative} · Takdir adayı {trust.reviews.summary.praise} · İnceleme gerektiren {trust.reviews.summary.needsHumanReview}</p>
                <ul className="mt-2 space-y-1">{trust.reviews.summary.themes.map(t => <li key={t.theme} className="flex justify-between border-b border-[var(--border)] pb-1"><span>{themeLabel[t.theme]}</span><span>{t.count}</span></li>)}</ul>
              </div>
              <div>
                <p className="font-semibold">İnceleme gerektiren yorumlar</p>
                {trust.reviews.flagged.length === 0 ? <p className="mt-1 text-[var(--muted)]">Yok.</p> : (
                  <ul className="mt-2 space-y-2">{trust.reviews.flagged.slice(0, 20).map(r => (
                    <li key={r.id} className="rounded border border-[var(--border)] p-2">
                      <p className="text-xs text-[var(--muted)]">{r.rating} yıldız · {r.hasOrder ? "siparişli" : "siparişsiz"} · {r.analysis.flags.map(f => flagLabel[f]).join(", ") || "düşük puan + güvenlik"}</p>
                      <p className="mt-1">{r.excerpt || "(metin yok)"}</p>
                    </li>
                  ))}</ul>
                )}
              </div>
            </div>
          )}
        </section>

        <section id="kuyruk" className="mt-8 rounded-lg border border-[var(--border)] bg-white p-5 shadow-[var(--shadow-card)]">
          <h2 className="text-base font-semibold text-[var(--brand-navy)]">Düzeltme kuyruğu</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">Kullanıcının “yaramadı” dediği cevaplar. Doğru kategoriyi işaretleyip onaylarsan kayıt değerlendirme setine aday olur (uzman onayıyla). Mesaj metni saklanmaz; kategori, risk ve kullanılan bilgi tabanı kayıtları görünür.</p>
          {queue.length === 0 ? <p className="mt-4 text-sm text-[var(--muted)]">Kuyruk boş.</p> : (
            <AdminTableWrap>
              <table className="w-full text-sm"><thead><tr className="text-left text-[var(--muted)]"><th className="py-2">Tarih</th><th>Tespit</th><th>Sebep</th><th>Risk</th><th>Bilgi kayıtları</th><th>Düzelt</th></tr></thead>
                <tbody>{queue.map(row => (
                  <tr key={row.id} className="border-t border-[var(--border)] align-top">
                    <td className="py-2 whitespace-nowrap">{new Date(row.created_at).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" })}{row.degraded && <span className="ml-1 text-[var(--muted)]">(kural)</span>}</td>
                    <td>{categoryLabel[row.detected_category] ?? row.detected_category}</td>
                    <td>{row.reason ? reasonLabel[row.reason] ?? row.reason : "—"}</td>
                    <td>{row.risk_level ?? "—"}</td>
                    <td><code className="text-xs">{row.knowledge_refs.join(", ") || "—"}</code></td>
                    <td>
                      <form action={reviewFeedbackAction} className="flex flex-wrap items-center gap-2">
                        <input type="hidden" name="id" value={row.id} />
                        <select name="corrected" defaultValue="" className="rounded border border-[var(--border)] px-2 py-1" aria-label="Doğru kategori">
                          <option value="">Kategori doğru</option>
                          {assistantCategories.filter(c => c !== row.detected_category).map(c => <option key={c} value={c}>{categoryLabel[c] ?? c}</option>)}
                        </select>
                        <button name="status" value="accepted" className="rounded bg-[var(--brand-navy)] px-3 py-1 font-semibold text-white">Onayla</button>
                        <button name="status" value="rejected" className="rounded border border-[var(--border)] px-3 py-1">Yoksay</button>
                      </form>
                    </td>
                  </tr>
                ))}</tbody></table>
            </AdminTableWrap>
          )}
        </section>
      </AdminPageShell>
    </AdminAccessGate>
  );
}
