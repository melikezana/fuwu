import Link from "next/link";
import { redirect } from "next/navigation";
import { ProviderDashboardShell } from "@/components/dashboard/ProviderDashboardUI";
import { DocumentCenter, type DocumentCenterItem } from "@/components/trust/DocumentCenter";
import { buildLoginRedirectUrl } from "@/lib/constants/navigation";
import { documentState } from "@/lib/trust/documents";
import { documentIssueLabels, documentStatusLabels, type DocumentStatus, type TrustDocument } from "@/lib/trust/types";
import { getServerAuthContext } from "@/services/auth/server";
import { readTrustApplication } from "@/services/trust/documents";

export const dynamic = "force-dynamic";
export const metadata = { title: "Belgelerim | Usta Paneli" };

// Ustaya ne yükleyeceğini açıkça söyleyen kısa yönlendirmeler (Armut, Thumbtack ve Google Local Services'teki gibi belge başına ayrı alan).
const guidance: Record<string, { help: string; expiry: DocumentCenterItem["expiry"] }> = {
  identity: { help: "Kimlik kartının ön ve arka yüzü. İki fotoğrafı da bu karta ekle; tek PDF'te birleşir.", expiry: "optional" },
  qualification: { help: "MYK Mesleki Yeterlilik Belgesi, ustalık/kalfalık belgesi ya da eşdeğer diploma. Birden fazla belgen varsa hepsini ekle.", expiry: "recommended" },
  authorized_service: { help: "Çalıştığın markanın yetkili servis belgesi (varsa).", expiry: "recommended" },
  business: { help: "Vergi levhası, esnaf ve sanatkârlar odası kaydı ya da şirket bilgilerini gösteren belge.", expiry: "none" },
  hygiene: { help: "Faaliyetine özgü hijyen eğitimi belgesi (ör. temizlik hizmetleri).", expiry: "optional" },
  criminal_record: { help: "e-Devlet'ten indirdiğin barkodlu adli sicil kaydı (son 3 ay içinde alınmış). PDF'i olduğu gibi yükle.", expiry: "none" },
};
const tone = (status: DocumentStatus): "green" | "orange" | "red" | "gray" => status === "approved" ? "green" : status === "uploaded" || status === "in_review" ? "orange" : status === "not_uploaded" ? "gray" : "red";

export default async function ProviderDocumentsPage() {
  const { user, supabase } = await getServerAuthContext();
  if (!user || !supabase) redirect(buildLoginRedirectUrl("/provider-dashboard/documents"));
  const [{ data: provider }, { data: application, error: applicationError }, { data: types, error: typesError }] = await Promise.all([
    supabase.from("providers").select("name,is_active").eq("user_id", user.id).maybeSingle(),
    supabase.from("provider_applications").select("id").eq("user_id", user.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("provider_document_types").select("code,label").eq("enabled", true).neq("purpose", "payment"),
  ]);
  const shell = (children: React.ReactNode) => <ProviderDashboardShell active="documents" title="Belgelerim" description="Kimlik ve mesleki belgelerini tek tek ya da hepsini birden gönder; inceleme durumunu buradan takip et." providerName={provider?.name ?? undefined} statusLabel={provider ? (provider.is_active ? "Usta hesabın aktif" : "Hesap pasif") : "Başvuru"}>{children}</ProviderDashboardShell>;

  if (applicationError) return shell(<p className="commerce-error" role="alert">Başvuru dosyan okunamadı. Bağlantını kontrol edip sayfayı yenile.</p>);
  if (!application) return shell(<section className="commerce-panel"><h2>Önce usta başvurusu</h2><p>Belge yükleyebilmek için önce başvurunu tamamla. Başvuru birkaç dakika sürer.</p><Link className="commerce-button" href="/provider-application">Başvuruya başla</Link></section>);
  if (typesError) return shell(<p className="commerce-error" role="alert">Belge türleri okunamadı. Güvenli yükleme kurulumu kontrol edilmeli.</p>);

  const { file, issue } = await readTrustApplication(application.id);
  const today = new Date().toISOString().slice(0, 10);
  const required = new Set((file?.rules ?? []).filter(r => r.enabled && r.required && r.legal_status === "approved" && r.reviewed_at && r.effective_date <= today && r.stage !== "payment" && (!r.category_id || r.category_id === file?.category_id)).map(r => r.document_type));
  const docs: TrustDocument[] = file?.documents ?? [];
  const items: DocumentCenterItem[] = (types ?? []).map(type => {
    const ofType = docs.filter(d => d.document_type === type.code).sort((a, b) => b.version - a.version);
    const current = ofType.find(d => !d.superseded) ?? null;
    const state = current ? documentState(current, today) : "not_uploaded";
    return {
      code: type.code,
      label: type.label,
      help: guidance[type.code]?.help ?? "İlgili belgeyi PDF ya da fotoğraf olarak yükle.",
      expiry: guidance[type.code]?.expiry ?? "optional",
      required: required.has(type.code) || type.code === "identity",
      current: current ? { id: current.id, status: state, statusLabel: current.expires_on && current.expires_on < today ? "Süresi doldu" : documentStatusLabels[state], tone: tone(state), version: current.version, expiresOn: current.expires_on, reason: current.reason, uploadedAt: current.created_at, openable: !current.storage_missing } : null,
      previous: ofType.filter(d => d.superseded).map(d => ({ id: d.id, version: d.version, statusLabel: documentStatusLabels[documentState(d, today)], uploadedAt: d.created_at, openable: !d.storage_missing })),
    };
  }).sort((a, b) => Number(b.required) - Number(a.required));

  return shell(<>
    {!file ? <p className="commerce-warning" role="alert">{documentIssueLabels[issue || "metadata_unreadable"]} Belgelerinin durumu şu an gösterilemiyor; yine de yeni belge gönderebilirsin.</p> : null}
    <DocumentCenter items={items} />
  </>);
}
