"use server";

import { isAuthSmsConfigured } from "@/lib/sms/availability";
import { getServerAuthContext } from "@/services/auth/server";
import { readTrustApplication } from "@/services/trust/documents";
import { listDevices } from "@/services/trust/passkeys";

// Fuwi sohbetinde "usta olmak istiyorum" diyen kişinin nerede kaldığı: giriş, başvuru, belgeler, Face ID.
// Yalnızca oturum sahibinin kendi kaydı okunur; belgelerin içeriği değil, yalnızca türü ve durumu döner.

export type UstaDocumentStatus = "missing" | "uploaded" | "in_review" | "approved" | "rejected" | "expired";
export type UstaDocument = { code: string; label: string; required: boolean; status: UstaDocumentStatus };
export type UstaState =
  | { signedIn: false }
  | {
      signedIn: true;
      application: { id: string; status: string } | null;
      approved: boolean;
      faceDevices: number;
      documents: UstaDocument[];
      /** SMS doğrulama kodu gerçekten gönderilebilir mi (Netgsm + Supabase kancası)? Kapalıysa telefon kodu istenmez. */
      smsEnabled: boolean;
    };

/** Başvuruda istenen temel belgeler (kimlik, mesleki yeterlilik, adli sicil); diğerleri varsa eklenir. */
const REQUIRED = new Set(["identity", "qualification", "criminal_record"]);
const ORDER = ["identity", "qualification", "criminal_record", "business", "authorized_service", "hygiene"];

export async function getUstaState(): Promise<UstaState> {
  const { supabase, user } = await getServerAuthContext();
  if (!supabase || !user) return { signedIn: false };
  const [{ data: application }, { data: provider }, { data: types }] = await Promise.all([
    supabase.from("provider_applications").select("id,status").eq("user_id", user.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("providers").select("id,is_approved").eq("user_id", user.id).maybeSingle(),
    supabase.from("provider_document_types").select("code,label").eq("enabled", true).neq("purpose", "payment"),
  ]);
  const statuses = new Map<string, UstaDocumentStatus>();
  if (application?.id) {
    const { file } = await readTrustApplication(application.id);
    for (const document of file?.documents ?? []) {
      const status = document.status as string;
      statuses.set(document.document_type, status === "approved" || status === "rejected" || status === "in_review" || status === "expired" ? status : "uploaded");
    }
  }
  const documents = (types ?? [])
    .filter(type => ORDER.includes(type.code))
    .sort((a, b) => ORDER.indexOf(a.code) - ORDER.indexOf(b.code))
    .map(type => ({ code: type.code, label: type.label, required: REQUIRED.has(type.code), status: statuses.get(type.code) ?? "missing" }));
  const faceDevices = provider ? await listDevices(user.id).then(list => list.length).catch(() => 0) : 0;
  return {
    signedIn: true,
    application: application ? { id: application.id, status: String(application.status ?? "pending") } : null,
    approved: Boolean(provider?.is_approved),
    faceDevices,
    documents,
    smsEnabled: isAuthSmsConfigured(),
  };
}
