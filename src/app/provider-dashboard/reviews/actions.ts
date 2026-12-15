"use server";
import { revalidatePath } from "next/cache";
import { isUuid } from "@/lib/utils/validation";
import { sanitizeText } from "@/lib/validations/text";
import { getServerAuthContext } from "@/services/auth/server";

/** Usta, kendi yorumuna bir kez herkese açık yanıt verir (araştırma: haksız puan şikâyeti). Yetki veritabanında (review_reply). */
export async function replyToReviewAction(_prev: { ok: boolean; message: string }, formData: FormData): Promise<{ ok: boolean; message: string }> {
  const reviewId = String(formData.get("reviewId") ?? "");
  const reply = sanitizeText(String(formData.get("reply") ?? ""), 600);
  if (!isUuid(reviewId)) return { ok: false, message: "Yorum bulunamadı." };
  if (reply.length < 2) return { ok: false, message: "Yanıt en az 2 karakter olmalı." };
  const { supabase, user } = await getServerAuthContext();
  if (!supabase || !user) return { ok: false, message: "Oturum gerekli." };
  const { data, error } = await supabase.rpc("review_reply" as never, { p_review_id: reviewId, p_reply: reply } as never);
  if (error) return { ok: false, message: "Yanıt kaydedilemedi." };
  const result = data as { error?: string } | null;
  if (result?.error === "already_replied") return { ok: false, message: "Bu yoruma zaten yanıt verdin." };
  if (result?.error) return { ok: false, message: "Yanıt kaydedilemedi." };
  revalidatePath("/provider-dashboard/reviews");
  return { ok: true, message: "Yanıtın yayında. Müşteriler yorumun altında görecek." };
}
