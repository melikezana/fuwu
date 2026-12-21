import { ShieldBan } from "lucide-react";

/** Askıdaki hesap: ne kapalı, nereye yazılacak. Yaptırımın kendisi veritabanı tetikleyicilerinde; bu kart yalnızca açıklar. */
export function SuspensionNotice({ suspendedAt }: { suspendedAt?: string | null }) {
  if (!suspendedAt) return null;
  return (
    <aside className="commerce-warning" role="status" data-testid="suspension-notice">
      <ShieldBan size={18} aria-hidden /> Hesabın {new Date(suspendedAt).toLocaleDateString("tr-TR")} tarihinde askıya alındı. Sipariş, mesaj ve yayın geçici olarak kapalı. İtiraz için <a href="mailto:fuwuhizmet@gmail.com">fuwuhizmet@gmail.com</a> adresine yaz.
    </aside>
  );
}
