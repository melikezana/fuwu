"use client";

import { useState } from "react";
import { Camera, Check, FileUp, Loader2, Trash2 } from "lucide-react";
import type { UstaDocument, UstaDocumentStatus } from "@/app/fuwi/actions";
import { attachPartnerDocument } from "@/app/provider-dashboard/profile/partner-actions";
import { DOCUMENT_MAX_FILES, DocumentPrepareError, documentFileProblem, prepareDocumentUpload } from "@/lib/trust/combine-documents";
import { sortDocuments } from "@/lib/trust/document-sort";
import { FUWI_TEXT, type FuwiText } from "@/lib/fuwi/i18n";

// Fuwi sohbeti içinde belge yükleme: usta belgelerinin hepsini tek seferde atar (dosya ya da kamera).
// Fuwi her dosyayı türüne yerleştirir, çok sayfalı belgeyi tek PDF yapar ve başvuruya ekler; admin incelemeye hazır alır.
// Sıralama dosya adından ve cihazda yapılır; kimlik ve adli sicil içeriği hiçbir yapay zekâ servisine gönderilmez.

const done = (status: UstaDocumentStatus) => status === "uploaded" || status === "in_review" || status === "approved";

export function UstaDocsCard({ documents, onSent, text = FUWI_TEXT.tr.docs }: { documents: UstaDocument[]; onSent: (sent: string[]) => void; text?: FuwiText["docs"] }) {
  const [files, setFiles] = useState<Record<string, File[]>>({});
  const [unsorted, setUnsorted] = useState<File[]>([]);
  const [status, setStatus] = useState<Record<string, UstaDocumentStatus>>(() => Object.fromEntries(documents.map(document => [document.code, document.status])));
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");
  const codes = documents.map(document => document.code);
  const queued = documents.filter(document => (files[document.code]?.length ?? 0) > 0);

  function place(code: string, picked: File[]) {
    setFiles(current => {
      const merged = [...(current[code] ?? []), ...picked].slice(0, DOCUMENT_MAX_FILES);
      return { ...current, [code]: merged };
    });
  }

  function add(list: FileList | null) {
    if (!list?.length) return;
    const picked = Array.from(list);
    const problem = picked.map(documentFileProblem).find(Boolean);
    const valid = picked.filter(file => !documentFileProblem(file));
    const { groups, unsorted: rest } = sortDocuments(valid, codes);
    groups.forEach((group, code) => place(code, group));
    setUnsorted(current => [...current, ...rest].slice(0, 20));
    const placed = [...groups.values()].reduce((sum, group) => sum + group.length, 0);
    setMessage([problem ?? "", placed ? text.placed(placed) : "", rest.length ? text.choose(rest.length) : ""].filter(Boolean).join(" "));
  }

  function assign(index: number, code: string) {
    const file = unsorted[index];
    if (!file || !code) return;
    place(code, [file]);
    setUnsorted(current => current.filter((_, i) => i !== index));
  }

  async function send() {
    if (sending || !queued.length) return;
    setSending(true); setMessage("");
    const sent: string[] = [];
    for (const document of queued) {
      setNotes(current => ({ ...current, [document.code]: text.preparing }));
      try {
        const file = await prepareDocumentUpload(files[document.code] ?? []);
        const form = new FormData();
        form.set("documentType", document.code);
        form.set("document", file, file.name);
        const result = await attachPartnerDocument({ ok: false, message: "" }, form);
        if (!result.ok) { setNotes(current => ({ ...current, [document.code]: result.message })); continue; }
        sent.push(document.code);
        setStatus(current => ({ ...current, [document.code]: "uploaded" }));
        setFiles(current => ({ ...current, [document.code]: [] }));
        setNotes(current => ({ ...current, [document.code]: "" }));
      } catch (error) {
        setNotes(current => ({ ...current, [document.code]: error instanceof DocumentPrepareError ? error.message : text.failed }));
      }
    }
    setSending(false);
    if (sent.length) onSent(sent);
  }

  return (
    <div className="fuwi-docs">
      <ul className="fuwi-doc-list">
        {documents.map(document => {
          const count = files[document.code]?.length ?? 0;
          const state = status[document.code];
          return (
            <li key={document.code} data-document-type={document.code}>
              <span className={done(state) ? "fuwi-doc-dot is-done" : "fuwi-doc-dot"} aria-hidden>{done(state) ? <Check size={14} /> : null}</span>
              <span className="fuwi-doc-name">{document.label}{document.required ? "" : <small> · {text.optional}</small>}</span>
              <span className="fuwi-doc-state">{count ? text.ready(count) : notes[document.code] || (state === "missing" && !document.required ? text.addIfAny : text.status[state])}</span>
            </li>
          );
        })}
      </ul>
      <div className="fuwi-doc-actions">
        <label className="fuwi-doc-pick"><FileUp size={18} aria-hidden /> {text.pick}
          <input className="sr-only" type="file" multiple accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" disabled={sending} onChange={event => { add(event.currentTarget.files); event.currentTarget.value = ""; }} />
        </label>
        <label className="fuwi-doc-pick"><Camera size={18} aria-hidden /> {text.camera}
          <input className="sr-only" type="file" accept="image/jpeg,image/png" capture="environment" disabled={sending} onChange={event => { add(event.currentTarget.files); event.currentTarget.value = ""; }} />
        </label>
      </div>
      {unsorted.length ? (
        <ul className="fuwi-doc-unsorted" aria-label={text.unsorted}>
          {unsorted.map((file, index) => (
            <li key={`${file.name}-${file.size}-${index}`}>
              <span>{file.name}</span>
              <label><span className="sr-only">{file.name}: {text.which}</span>
                <select defaultValue="" onChange={event => assign(index, event.currentTarget.value)}>
                  <option value="" disabled>{text.which}</option>
                  {documents.map(document => <option key={document.code} value={document.code}>{document.label}</option>)}
                </select>
              </label>
              <button type="button" aria-label={text.remove(file.name)} onClick={() => setUnsorted(current => current.filter((_, i) => i !== index))}><Trash2 size={16} aria-hidden /></button>
            </li>
          ))}
        </ul>
      ) : null}
      {message ? <p className="fuwi-doc-note" role="status">{message}</p> : null}
      <button type="button" className="fuwi-primary" disabled={sending || !queued.length} onClick={() => void send()}>
        {sending ? <><Loader2 className="fuwi-spin" size={18} aria-hidden /> {text.sending}</> : queued.length ? text.sendN(queued.length) : text.sendEmpty}
      </button>
    </div>
  );
}
