"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Camera, CheckCircle2, FileText, Loader2, Plus, Send, Trash2, Upload } from "lucide-react";
import { attachPartnerDocument } from "@/app/provider-dashboard/profile/partner-actions";
import { DOCUMENT_MAX_FILES, DocumentPrepareError, documentFileProblem, prepareDocumentUpload } from "@/lib/trust/combine-documents";
import { sortDocuments } from "@/lib/trust/document-sort";
import { useHydrated } from "@/lib/useHydrated";

export type DocumentCenterItem = {
  code: string;
  label: string;
  help: string;
  required: boolean;
  expiry: "none" | "optional" | "recommended";
  current: { id: string; status: string; statusLabel: string; tone: "green" | "orange" | "red" | "gray"; version: number; expiresOn: string | null; reason: string | null; uploadedAt: string; openable: boolean } | null;
  previous: { id: string; version: number; statusLabel: string; uploadedAt: string; openable: boolean }[];
};

type Draft = { files: File[]; previews: string[]; expiresOn: string; phase: "idle" | "working" | "done" | "error"; message: string };
const emptyDraft: Draft = { files: [], previews: [], expiresOn: "", phase: "idle", message: "" };
const date = (value: string) => new Date(value).toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul", day: "numeric", month: "long", year: "numeric" });

/**
 * Belgelerim: her belge türünün kendi kartı, durumu ve yükleme alanı vardır.
 * Bir türe birden fazla sayfa/fotoğraf eklenebilir (tek PDF'te birleşir);
 * birden fazla türü doldurup "Hepsini gönder" ile tek seferde gönderilebilir.
 */
export function DocumentCenter({ items }: { items: DocumentCenterItem[] }) {
  const router = useRouter();
  const ready = useHydrated();
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [sendingAll, setSendingAll] = useState(false);
  const [unsorted, setUnsorted] = useState<File[]>([]);
  const [bulkMessage, setBulkMessage] = useState("");
  const busy = useRef(false);
  const draft = (code: string) => drafts[code] ?? emptyDraft;
  const patch = (code: string, next: Partial<Draft>) => setDrafts(all => ({ ...all, [code]: { ...(all[code] ?? emptyDraft), ...next } }));
  const queued = useMemo(() => items.filter(item => (drafts[item.code]?.files.length ?? 0) > 0 && drafts[item.code]?.phase !== "done"), [items, drafts]);

  // Önizleme adresleri sayfadan çıkınca serbest bırakılır.
  const allPreviews = useRef<string[]>([]);
  useEffect(() => () => allPreviews.current.forEach(url => URL.revokeObjectURL(url)), []);

  function addFiles(code: string, list: FileList | File[] | null) {
    if (!list?.length) return;
    const current = draft(code);
    const picked = Array.from(list);
    const problem = picked.map(documentFileProblem).find(Boolean);
    const room = DOCUMENT_MAX_FILES - current.files.length;
    const accepted = picked.filter(file => !documentFileProblem(file)).slice(0, Math.max(room, 0));
    const previews = accepted.map(file => {
      const url = file.type.startsWith("image/") ? URL.createObjectURL(file) : "";
      if (url) allPreviews.current.push(url);
      return url;
    });
    patch(code, {
      files: [...current.files, ...accepted],
      previews: [...current.previews, ...previews],
      phase: "idle",
      message: problem ?? (picked.length > room ? `Bir belgeye en fazla ${DOCUMENT_MAX_FILES} sayfa eklenebilir.` : ""),
    });
  }

  /** Tek seferde seçilen dosyalar türlerine ayrılır; adından anlaşılamayanın türünü usta seçer. */
  function addBulk(list: FileList | null) {
    if (!list?.length) return;
    const { groups, unsorted: rest } = sortDocuments(Array.from(list), items.map(item => item.code));
    groups.forEach((files, code) => addFiles(code, files));
    const placed = [...groups.values()].reduce((sum, files) => sum + files.length, 0);
    setUnsorted(current => [...current, ...rest].slice(0, 20));
    setBulkMessage([placed ? `${placed} dosya türüne yerleşti.` : "", rest.length ? `${rest.length} dosyanın türünü seç.` : ""].filter(Boolean).join(" "));
  }

  function assign(index: number, code: string) {
    const file = unsorted[index];
    if (!file || !code) return;
    addFiles(code, [file]);
    setUnsorted(current => current.filter((_, i) => i !== index));
  }

  function removeFile(code: string, index: number) {
    const current = draft(code);
    patch(code, { files: current.files.filter((_, i) => i !== index), previews: current.previews.filter((_, i) => i !== index), message: "" });
  }

  function moveFile(code: string, index: number, step: -1 | 1) {
    const current = draft(code);
    const target = index + step;
    if (target < 0 || target >= current.files.length) return;
    const files = [...current.files], previews = [...current.previews];
    [files[index], files[target]] = [files[target], files[index]];
    [previews[index], previews[target]] = [previews[target], previews[index]];
    patch(code, { files, previews });
  }

  async function send(item: DocumentCenterItem): Promise<boolean> {
    const current = drafts[item.code] ?? emptyDraft;
    if (!current.files.length) return false;
    patch(item.code, { phase: "working", message: current.files.length > 1 ? "Sayfalar tek PDF'te birleştiriliyor…" : "Hazırlanıyor…" });
    try {
      const file = await prepareDocumentUpload(current.files);
      patch(item.code, { message: "Güvenli alana yükleniyor…" });
      const form = new FormData();
      form.set("documentType", item.code);
      form.set("document", file, file.name);
      if (current.expiresOn) form.set("expiresOn", current.expiresOn);
      const result = await attachPartnerDocument({ ok: false, message: "" }, form);
      if (!result.ok) { patch(item.code, { phase: "error", message: result.message }); return false; }
      patch(item.code, { phase: "done", files: [], previews: [], expiresOn: "", message: "Gönderildi. İnceleme sonrası durumu burada güncellenir." });
      return true;
    } catch (error) {
      patch(item.code, { phase: "error", message: error instanceof DocumentPrepareError ? error.message : "Belge gönderilemedi. Seçimlerin korundu; yeniden dene." });
      return false;
    }
  }

  async function sendOne(item: DocumentCenterItem) {
    if (busy.current) return;
    busy.current = true;
    try { if (await send(item)) router.refresh(); } finally { busy.current = false; }
  }

  async function sendAll() {
    if (busy.current || queued.length === 0) return;
    busy.current = true; setSendingAll(true);
    let sent = 0;
    try {
      // Sırayla gönderilir: biri hata verirse diğerleri yine gönderilir, hatalı kart seçimini korur.
      for (const item of queued) if (await send(item)) sent += 1;
      if (sent) router.refresh();
    } finally { busy.current = false; setSendingAll(false); }
  }

  const done = items.filter(item => item.current?.tone === "green").length;
  const missingRequired = items.filter(item => item.required && (!item.current || item.current.tone === "red")).length;

  return (
    <div className="doc-center">
      <section className="doc-summary" aria-label="Belge özeti">
        <div><strong>{done}/{items.length}</strong><span>onaylı belge</span></div>
        <div><strong>{items.filter(item => item.current && item.current.tone === "orange").length}</strong><span>incelemede</span></div>
        <div className={missingRequired ? "is-alert" : undefined}><strong>{missingRequired}</strong><span>eksik zorunlu belge</span></div>
      </section>
      <section className="doc-bulk" aria-labelledby="doc-bulk-title" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); if (ready) addBulk(event.dataTransfer.files); }}>
        <label className="doc-bulk-drop" htmlFor="doc-bulk-input">
          <Upload size={28} aria-hidden />
          <strong id="doc-bulk-title">Belgeleri tek seferde ekle</strong>
          <span>Fotoğraf ya da PDF, birden fazla. Türlerine biz ayırırız.</span>
        </label>
        <input accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" className="sr-only" disabled={!ready} id="doc-bulk-input" multiple onChange={event => { addBulk(event.currentTarget.files); event.currentTarget.value = ""; }} type="file" />
        {bulkMessage ? <p className="doc-bulk-status" role="status">{bulkMessage}</p> : null}
        {unsorted.length ? (
          <ul className="doc-unsorted" aria-label="Türü seçilecek dosyalar">
            {unsorted.map((file, index) => (
              <li key={`${file.name}-${file.size}-${index}`}>
                <span className="doc-unsorted-name">{file.name}</span>
                <label><span className="sr-only">{file.name} hangi belge?</span>
                  <select defaultValue="" onChange={event => assign(index, event.currentTarget.value)}>
                    <option disabled value="">Hangi belge?</option>
                    {items.map(item => <option key={item.code} value={item.code}>{item.label}</option>)}
                  </select>
                </label>
                <button aria-label={`${file.name} dosyasını çıkar`} onClick={() => setUnsorted(current => current.filter((_, i) => i !== index))} type="button"><Trash2 size={16} /></button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
      <p className="doc-intro">Ya da her belgeyi kendi kartına ekle. Çok sayfalı belge tek PDF olur; hazır olanları <strong>Hepsini gönder</strong> ile birlikte gönder.</p>

      <div className="doc-list">
        {items.map(item => {
          const d = draft(item.code);
          const working = d.phase === "working";
          const inputId = `doc-${item.code}`;
          return (
            <article className="doc-card" data-document-type={item.code} key={item.code} aria-labelledby={`${inputId}-title`}>
              <header className="doc-card-head">
                <span className="doc-card-icon" aria-hidden><FileText size={20} /></span>
                <div className="doc-card-title">
                  <h2 id={`${inputId}-title`}>{item.label}</h2>
                  <p>{item.help}</p>
                </div>
                <div className="doc-card-badges">
                  {item.required ? <span className="doc-badge is-required">Zorunlu</span> : <span className="doc-badge">İsteğe bağlı</span>}
                  <span className={`doc-badge is-${item.current?.tone ?? "gray"}`}>{item.current?.statusLabel ?? "Yüklenmedi"}</span>
                </div>
              </header>

              {item.current ? (
                <div className="doc-current">
                  <p>Son gönderim: {date(item.current.uploadedAt)} · Sürüm {item.current.version}{item.current.expiresOn ? ` · Geçerlilik: ${date(item.current.expiresOn)}` : ""}</p>
                  {item.current.reason ? <p className="doc-reason" role="note">İnceleme notu: {item.current.reason}</p> : null}
                  {item.current.openable ? <a className="commerce-text-link" href={`/api/provider-documents/${item.current.id}`} rel="noreferrer" target="_blank">Gönderdiğim belgeyi aç</a> : null}
                  {item.previous.length ? (
                    <details className="doc-history">
                      <summary>Önceki sürümler ({item.previous.length})</summary>
                      <ul>{item.previous.map(prev => <li key={prev.id}>Sürüm {prev.version} · {date(prev.uploadedAt)} · {prev.statusLabel}{prev.openable ? <> · <a href={`/api/provider-documents/${prev.id}`} rel="noreferrer" target="_blank">Aç</a></> : null}</li>)}</ul>
                    </details>
                  ) : null}
                </div>
              ) : null}

              {d.files.length ? (
                <ol className="doc-pages" aria-label={`${item.label} için seçilen sayfalar`}>
                  {d.files.map((file, index) => (
                    <li key={`${file.name}-${index}`}>
                      {d.previews[index] ? (
                        // eslint-disable-next-line @next/next/no-img-element -- yerel önizleme (blob:) Next Image ile gösterilemez
                        <img alt="" src={d.previews[index]} />
                      ) : <span className="doc-pdf" aria-hidden>PDF</span>}
                      <span className="doc-page-name">{index + 1}. {file.name}</span>
                      <span className="doc-page-actions">
                        <button aria-label={`${index + 1}. sayfayı yukarı taşı`} disabled={working || index === 0} onClick={() => moveFile(item.code, index, -1)} type="button"><ArrowUp size={16} /></button>
                        <button aria-label={`${index + 1}. sayfayı aşağı taşı`} disabled={working || index === d.files.length - 1} onClick={() => moveFile(item.code, index, 1)} type="button"><ArrowDown size={16} /></button>
                        <button aria-label={`${index + 1}. sayfayı çıkar`} disabled={working} onClick={() => removeFile(item.code, index)} type="button"><Trash2 size={16} /></button>
                      </span>
                    </li>
                  ))}
                </ol>
              ) : null}

              <div className="doc-pickers">
                <label className={`doc-pick${!ready || working ? " is-disabled" : ""}`}>
                  {d.files.length ? <Plus size={18} aria-hidden /> : <Upload size={18} aria-hidden />}
                  {d.files.length ? "Sayfa ekle" : item.current ? "Yeni sürüm seç" : "Dosya seç"}
                  <input accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" disabled={!ready || working} multiple onChange={event => { addFiles(item.code, event.currentTarget.files); event.currentTarget.value = ""; }} type="file" />
                </label>
                <label className={`doc-pick is-camera${!ready || working ? " is-disabled" : ""}`}>
                  <Camera size={18} aria-hidden />Fotoğraf çek
                  <input accept="image/jpeg,image/png" capture="environment" disabled={!ready || working} onChange={event => { addFiles(item.code, event.currentTarget.files); event.currentTarget.value = ""; }} type="file" />
                </label>
              </div>

              {d.files.length && item.expiry !== "none" ? (
                <label className="commerce-field doc-expiry">
                  Son geçerlilik tarihi {item.expiry === "recommended" ? "(belgede yazıyorsa ekle)" : "(varsa)"}
                  <input disabled={working} min={new Date().toISOString().slice(0, 10)} onChange={event => patch(item.code, { expiresOn: event.currentTarget.value })} type="date" value={d.expiresOn} />
                </label>
              ) : null}

              {d.message ? <p className={d.phase === "error" ? "commerce-error" : d.phase === "done" ? "commerce-notice" : "commerce-help"} role={d.phase === "error" ? "alert" : "status"}>{d.phase === "done" ? <CheckCircle2 aria-hidden size={16} /> : null}{d.message}</p> : null}

              {d.files.length ? (
                <div className="doc-card-actions">
                  <button className="commerce-button" disabled={!ready || working || sendingAll} onClick={() => void sendOne(item)} type="button">
                    {working ? <Loader2 aria-hidden className="animate-spin" size={18} /> : <Send aria-hidden size={18} />}
                    {working ? "Gönderiliyor…" : d.files.length > 1 ? `${d.files.length} sayfayı tek belge olarak gönder` : "Bu belgeyi gönder"}
                  </button>
                  {item.current ? <p className="commerce-help">Yeni gönderim önceki sürümün yerine geçer ve yeniden incelenir. Tüm sayfaları birlikte seç.</p> : null}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>

      {queued.length > 1 ? (
        <div className="doc-send-all" role="region" aria-label="Toplu gönderim">
          <span>{queued.length} belge gönderilmeye hazır</span>
          <button className="commerce-button" disabled={!ready || sendingAll} onClick={() => void sendAll()} type="button">
            {sendingAll ? <Loader2 aria-hidden className="animate-spin" size={18} /> : <Send aria-hidden size={18} />}
            {sendingAll ? "Gönderiliyor…" : "Hepsini gönder"}
          </button>
        </div>
      ) : null}

      <p className="commerce-help doc-footnote">PDF, JPG veya PNG. Bir belgeye en fazla {DOCUMENT_MAX_FILES} sayfa; birleşik dosya en fazla 5 MB olur, büyük fotoğraflar otomatik küçültülür. Kimlik numaranı veya IBAN&apos;ını mesaj olarak yazma; yalnızca belgeyi yükle.</p>
    </div>
  );
}
