"use server";

import { revalidatePath } from "next/cache";
import { clearAdminReviewReply, deleteAdminReview, type AdminActionResult } from "@/services/admin/sections";

export async function deleteReviewAction(
  formData: FormData,
): Promise<AdminActionResult> {
  const id = String(formData.get("reviewId") ?? "");
  const result = await deleteAdminReview(id);
  if (result.ok) {
    revalidatePath("/admin/reviews");
  }
  return result;
}

export async function clearReviewReplyAction(formData: FormData): Promise<AdminActionResult> {
  const id = String(formData.get("reviewId") ?? "");
  const reason = String(formData.get("reason") ?? "");
  const result = await clearAdminReviewReply(id, reason);
  if (result.ok) revalidatePath("/admin/reviews");
  return result;
}
