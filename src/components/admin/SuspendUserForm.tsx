"use client";

import { ShieldBan, ShieldCheck } from "lucide-react";
import { useActionState } from "react";
import { suspendUserAction } from "@/app/admin/users/[id]/actions";

/** Hesap askıya alma: neden zorunlu, karar denetim kaydına düşer; askı kaldırma tek tık. */
export function SuspendUserForm({ userId, suspendedAt, suspendedReason }: { userId: string; suspendedAt: string | null; suspendedReason: string | null }) {
  const [state, action, pending] = useActionState(suspendUserAction, null);
  const suspended = Boolean(suspendedAt);
  return (
    <form action={action} className="grid gap-3" data-testid="suspend-user-form">
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="mode" value={suspended ? "lift" : "suspend"} />
      {suspended ? (
        <p className="commerce-warning" role="status">Hesap askıda ({new Date(suspendedAt!).toLocaleDateString("tr-TR")}). Neden: {suspendedReason || "—"}. Sipariş, mesaj ve yayın kapalı.</p>
      ) : (
        <label className="commerce-field">Askıya alma nedeni (kayda geçer)
          <input className="premium-control" name="reason" maxLength={300} placeholder="Örn. müşteri şikâyeti inceleniyor" required />
        </label>
      )}
      <button type="submit" className={suspended ? "commerce-secondary" : "commerce-button"} disabled={pending}>
        {suspended ? <><ShieldCheck size={16} aria-hidden /> Askıyı kaldır</> : <><ShieldBan size={16} aria-hidden /> Hesabı askıya al</>}
      </button>
      {state && <p role="status" className={state.ok ? "commerce-help" : "commerce-error"}>{state.message}</p>}
    </form>
  );
}
