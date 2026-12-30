import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, Sparkles } from "lucide-react";
import type { SecretaryAgenda } from "@/lib/providers/secretary";

/** Sekreter kartının ortak görünümü. Usta ve müşteri aynı kartı görür; içindeki notlar her birinin kendi kaydından gelir. */
export function SecretaryCard({ agenda, emptyHelp, children }: { agenda: SecretaryAgenda; emptyHelp: string; children?: ReactNode }) {
  const count = agenda.notes.length;
  return (
    <section className="commerce-panel fuwi-secretary" aria-labelledby="fuwi-secretary-title">
      <p className="commerce-eyebrow">SEKRETERİN FUWİ</p>
      <h2 id="fuwi-secretary-title"><Sparkles size={21} aria-hidden /> {agenda.greeting} {count ? `Sana ${count} notum var.` : "Bekleyen işin yok."}</h2>
      {count ? (
        <ol className="fuwi-secretary-list">
          {agenda.notes.map(note => (
            <li key={note.kind} className={note.urgent ? "is-urgent" : undefined}>
              <p>{note.urgent && <span className="doc-badge is-orange">Önce bu</span>} {note.text}</p>
              <Link className={note.urgent ? "commerce-button" : "commerce-secondary"} href={note.href}>{note.cta} <ArrowRight size={17} aria-hidden /></Link>
            </li>
          ))}
        </ol>
      ) : <p className="commerce-help">{emptyHelp}</p>}
      {agenda.hidden > 0 && <p className="commerce-help">{agenda.hidden} not daha var; bunlar bitince sıradakini gösteririm.</p>}
      {children}
    </section>
  );
}
