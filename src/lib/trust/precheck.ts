import { documentState, missingRequirements } from "./documents";
import type { TrustApplication, TrustDocument } from "./types";

/**
 * Fuwi ön kontrolü: admin başvuruyu açtığında hazır bir kontrol listesi görür. Karar her zaman
 * admin'dedir; bu liste hiçbir durumu değiştirmez.
 *
 * Bilinçli sınır (KVKK): kimlik ve mesleki belgelerin İÇERİĞİ yapay zekâ sağlayıcısına gönderilmez.
 * Kontrol, sistemde zaten bulunan kayıtlardan yapılır: belge var mı, durumu ne, süresi dolmuş mu,
 * dosya güvenli depoda mı, telefon doğrulandı mı, tanıtımda iletişim bilgisi var mı. Belgenin
 * kendisini admin "Aç" ile görür.
 */

export type CheckTone = "ok" | "review" | "missing" | "warn" | "optional";
export type PrecheckItem = { key: string; label: string; status: string; tone: CheckTone; href?: string };
export type Precheck = { items: PrecheckItem[]; ready: number; total: number; verdict: "ready" | "review" | "incomplete"; missing: string[]; requestMessage: string | null };

export type PrecheckApplication = { fullName: string; category: string; description: string; experience: string; phoneVerified: boolean | null };

const contactPattern = /(?:\+?90[\s.-]?)?\(?0?5\d{2}\)?[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2}|https?:\/\/\S+|www\.\S+|[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}|instagram|whatsapp|wa\.me/iu;

function currentOf(docs: TrustDocument[], type: string) {
  return docs.filter(d => d.document_type === type && !d.superseded).sort((a, b) => b.version - a.version)[0] ?? null;
}

function soon(date: string | null, today: string, days: number) {
  if (!date) return false;
  const limit = new Date(`${today}T00:00:00Z`);
  limit.setUTCDate(limit.getUTCDate() + days);
  return date >= today && date <= limit.toISOString().slice(0, 10);
}

function documentItem(key: string, label: string, doc: TrustDocument | null, required: boolean, today: string): PrecheckItem {
  if (!doc) return { key, label, status: required ? "Yüklenmedi" : "Yok · isteğe bağlı", tone: required ? "missing" : "optional" };
  const href = doc.storage_missing ? undefined : `/api/provider-documents/${doc.id}`;
  const state = documentState(doc, today);
  if (state === "technical_error") return { key, label, status: "Dosya depoda bulunamadı", tone: "warn" };
  if (doc.expires_on && doc.expires_on < today) return { key, label, status: "Süresi dolmuş", tone: "missing", href };
  if (state === "approved") return { key, label, status: soon(doc.expires_on, today, 30) ? "Onaylı · 30 gün içinde doluyor" : "Onaylı", tone: soon(doc.expires_on, today, 30) ? "warn" : "ok", href };
  if (state === "resubmit") return { key, label, status: "Düzeltme istendi", tone: "missing", href };
  if (state === "rejected") return { key, label, status: "Reddedildi", tone: "missing", href };
  return { key, label, status: "Yüklendi · incelemeni bekliyor", tone: "review", href };
}

export function buildPrecheck(application: PrecheckApplication, file: TrustApplication | null, today = new Date().toISOString().slice(0, 10)): Precheck {
  const docs = file?.documents ?? [];
  const requiredTypes = new Set(file ? missingRequirements(file.rules, [], file.category_id, "publication", today).map(rule => rule.document_type) : []);
  const items: PrecheckItem[] = [];

  items.push(application.phoneVerified === false
    ? { key: "phone", label: "Telefon", status: "SMS ile doğrulanmadı · arayıp teyit et", tone: "warn" }
    : file?.phone_verified || application.phoneVerified
      ? { key: "phone", label: "Telefon", status: "Doğrulandı", tone: "ok" }
      : { key: "phone", label: "Telefon", status: "Doğrulama bekleniyor", tone: "review" });

  items.push(documentItem("identity", "Kimlik", currentOf(docs, "identity"), true, today));
  items.push(documentItem("qualification", `Ustalık belgesi${application.category ? ` · ${application.category}` : ""}`, currentOf(docs, "qualification"), requiredTypes.has("qualification"), today));
  for (const type of ["authorized_service", "hygiene"]) {
    const doc = currentOf(docs, type);
    if (doc || requiredTypes.has(type)) items.push(documentItem(type, doc?.label ?? (type === "hygiene" ? "Hijyen belgesi" : "Yetkili servis belgesi"), doc, requiredTypes.has(type), today));
  }
  items.push(documentItem("business", "Esnaf / vergi bilgisi", currentOf(docs, "business"), requiredTypes.has("business"), today));

  const intro = `${application.description} ${application.experience}`.trim();
  items.push(contactPattern.test(intro)
    ? { key: "intro", label: "Tanıtım yazısı", status: "İletişim bilgisi içeriyor · yayından önce çıkarılmalı", tone: "warn" }
    : intro.length < 40
      ? { key: "intro", label: "Tanıtım yazısı", status: "Çok kısa · usta panelinden Fuwi ile yazabilir", tone: "warn" }
      : { key: "intro", label: "Tanıtım yazısı", status: "Uygun", tone: "ok" });

  if (file && !file.bound) items.push({ key: "account", label: "Hesap bağlantısı", status: "Başvuru bir hesaba bağlı değil", tone: "warn" });

  const counted = items.filter(item => item.tone !== "optional");
  const ready = counted.filter(item => item.tone === "ok").length;
  const missing = items.filter(item => item.tone === "missing").map(item => item.label.split(" · ")[0]);
  const verdict: Precheck["verdict"] = missing.length ? "incomplete" : counted.every(item => item.tone === "ok") ? "ready" : "review";
  const firstName = application.fullName.trim().split(/\s+/)[0] ?? "";
  const requestMessage = missing.length
    ? `Merhaba${firstName ? ` ${firstName}` : ""}, FUWU başvurunu inceledik. Devam edebilmemiz için şu belgeler eksik ya da yenilenmeli: ${missing.join(", ")}. Usta panelinde "Belgelerim" sayfasından yükleyebilirsin. Teşekkürler, FUWU`
    : null;
  return { items, ready, total: counted.length, verdict, missing, requestMessage };
}
