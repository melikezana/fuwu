"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";
import { Loader2 } from "lucide-react";
import { ACCOUNT_TERMS_VERSION, cleanFullName, completeProfileErrors } from "@/lib/account/consent";
import { appRoutes } from "@/lib/constants/navigation";
import { createClient } from "@/lib/supabase/client";

type Result = { ok?: boolean; error?: string } | null;

/** Telefonla ilk girişten sonra tek adım: ad soyad + isteğe bağlı kampanya izni. */
export function CompleteProfileForm({ next }: { next: string }) {
  const [name, setName] = useState("");
  const [marketing, setMarketing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = cleanFullName(name);
    if (!cleaned.ok) { setError(cleaned.error); return; }
    const db = createClient();
    if (!db) { setError(completeProfileErrors.invalid_request); return; }
    setBusy(true); setError("");
    const { data, error: rpcError } = await db.rpc("account_complete_profile" as never, {
      p_full_name: cleaned.name, p_marketing: marketing, p_terms_version: ACCOUNT_TERMS_VERSION, p_source: "web",
    } as never);
    const result = data as Result;
    if (rpcError || !result?.ok) {
      setBusy(false);
      setError(completeProfileErrors[result?.error ?? ""] ?? completeProfileErrors.invalid_request);
      return;
    }
    window.location.assign(next);
  }

  return (
    <form className="login-card login-form" data-testid="complete-profile-form" noValidate onSubmit={submit}>
      <label className="login-label" htmlFor="profile-name">Adın ve soyadın</label>
      <input
        aria-describedby="profile-name-hint profile-status"
        autoComplete="name"
        autoFocus
        className="login-input"
        disabled={busy}
        id="profile-name"
        maxLength={80}
        onChange={(event) => setName(event.target.value)}
        placeholder="Ör. Ayşe Yılmaz"
        value={name}
      />
      <p className="login-hint" id="profile-name-hint">Usta randevuda seni bu adla karşılar.</p>
      <label className="login-check">
        <input checked={marketing} disabled={busy} onChange={(event) => setMarketing(event.target.checked)} type="checkbox" />
        <span>Kampanya ve fırsatlardan SMS ve e-postayla haberdar olmak istiyorum. İstediğin an kapatabilirsin.</span>
      </label>
      <p aria-live="polite" className={error ? "login-status is-error" : "sr-only"} id="profile-status" role="status">{error}</p>
      <button className="login-submit" disabled={busy} type="submit">
        {busy ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : null}
        Başla
      </button>
      <p className="login-legal">
        Devam ederek <Link href={appRoutes.terms}>Kullanım Şartları</Link>&apos;nı kabul etmiş ve{" "}
        <Link href={appRoutes.kvkk}>KVKK Aydınlatma Metni</Link>&apos;ni okumuş olursun.
      </p>
    </form>
  );
}
