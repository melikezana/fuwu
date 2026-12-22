"use server";

import { revalidatePath } from "next/cache";
import { assistantCategories } from "@/lib/ai/assistant-schema";
import { reviewAiFeedback } from "@/services/admin/ai-intelligence";

export async function reviewFeedbackAction(formData: FormData) {
  const id = Number(formData.get("id"));
  const status = String(formData.get("status") ?? "");
  const corrected = String(formData.get("corrected") ?? "");
  if (!Number.isInteger(id) || id <= 0 || !["reviewed", "accepted", "rejected"].includes(status)) return;
  const category = (assistantCategories as readonly string[]).includes(corrected) ? corrected : null;
  await reviewAiFeedback(id, category, status as "reviewed" | "accepted" | "rejected");
  revalidatePath("/admin/ai");
}
