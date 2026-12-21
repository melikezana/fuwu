"use server";
import { revalidatePath } from "next/cache";
import { setUserSuspension } from "@/services/admin/users";
import { sanitizeText } from "@/lib/validations/text";

export async function suspendUserAction(_prev: { ok: boolean; message: string } | null, formData: FormData) {
  const userId = String(formData.get("userId") ?? "");
  const mode = String(formData.get("mode") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return { ok: false, message: "Geçersiz kullanıcı." };
  const reason = mode === "lift" ? null : sanitizeText(String(formData.get("reason") ?? ""), 300);
  if (mode !== "lift" && !reason) return { ok: false, message: "Askıya alma nedeni zorunlu (kayda geçer)." };
  const result = await setUserSuspension(userId, reason);
  if (result.ok) { revalidatePath(`/admin/users/${userId}`); revalidatePath("/admin/users"); revalidatePath("/providers"); revalidatePath("/services"); }
  return { ok: result.ok, message: result.message };
}
