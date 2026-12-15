"use client";
import { useActionState } from "react";
import { replyToReviewAction } from "@/app/provider-dashboard/reviews/actions";

// Usta yorum yanıtı: tek seferlik, 600 karakter, nazik dil; gönderilince herkese açık görünür.
export function ReviewReplyForm({ reviewId }: { reviewId: string }) {
  const [state, action, pending] = useActionState(replyToReviewAction, { ok: false, message: "" });
  if (state.ok) return <p className="mt-3 text-sm font-semibold text-[var(--fuwu-success)]" role="status">{state.message}</p>;
  return (
    <form action={action} className="mt-3 grid gap-2">
      <input type="hidden" name="reviewId" value={reviewId} />
      <label className="text-xs font-semibold text-[var(--muted)]" htmlFor={`reply-${reviewId}`}>Yanıtla (herkese açık, bir kez)</label>
      <textarea id={`reply-${reviewId}`} name="reply" maxLength={600} minLength={2} required rows={3} className="premium-control w-full rounded-[14px] px-3.5 py-2 text-sm" placeholder="Teşekkür et ya da durumu kısaca açıkla. Müşteriyi suçlayan ifadeler yayından kaldırılır." />
      {state.message ? <p className="text-sm text-[var(--fuwu-danger)]" role="alert">{state.message}</p> : null}
      <button type="submit" className="commerce-secondary justify-self-start" disabled={pending}>{pending ? "Gönderiliyor…" : "Yanıtı yayınla"}</button>
    </form>
  );
}
