"use client";

import Image from "next/image";
import { useCallback, useRef, useState, type FormEvent } from "react";
import { Check, ChevronDown, Loader2, MapPin, Mic, Search, Sparkles, Square } from "lucide-react";
import { useSessionProfile } from "@/components/auth/SessionProfileProvider";
import { Dialog } from "@/components/ui/dialog";
import { useDistrictPreference } from "@/lib/app/district-preference";
import { useSpeechDictation } from "@/lib/hooks/useSpeechDictation";
import { appRoutes } from "@/lib/constants/navigation";
import { servicePhotos } from "@/lib/service-photos";
import { trackFilterUsed } from "@/services/analytics";
import { cn } from "@/lib/utils";

function firstName(fullName?: string | null) {
  const name = fullName?.trim().split(/\s+/)[0] ?? "";
  return name.includes("@") ? "" : name;
}

export function AppHomeTop({ districts, suggestions }: { districts: string[]; suggestions: string[] }) {
  const { profile } = useSessionProfile();
  const [district, setDistrict] = useDistrictPreference(districts);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const name = firstName(profile?.full_name);
  // Sesli arama: konuşurken kutuya canlı yazılır, cümle bitince arama kendiliğinden yapılır.
  // Tarayıcıda konuşma tanıma yoksa (ör. Instagram tarayıcısı) kısa kayıt sunucuda yazıya dökülür.
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const showSpoken = useCallback((text: string) => { if (input.current) input.current.value = text; }, []);
  const searchSpoken = useCallback((text: string) => {
    if (!input.current || !text) return;
    input.current.value = text;
    form.current?.requestSubmit();
  }, []);
  const dictation = useSpeechDictation(searchSpoken, showSpoken);
  const listening = dictation.listening;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const query = String(new FormData(event.currentTarget).get("q") ?? "").trim();
    trackFilterUsed({ category: "", district, hasQuery: Boolean(query) });
  }

  function choose(next: string) {
    setDistrict(next);
    closeSheet();
  }

  function closeSheet() {
    setSheetOpen(false);
    setFilter("");
  }

  const needle = filter.trim().toLocaleLowerCase("tr");
  const options = ["", ...districts].filter(item => !needle || (item || "Tüm İstanbul").toLocaleLowerCase("tr").includes(needle));

  return (
    <section aria-labelledby="app-home-title" className="app-top">
      <button className="app-location" onClick={() => setSheetOpen(true)} type="button" aria-haspopup="dialog">
        <span className="app-location-icon"><MapPin aria-hidden size={16} /></span>
        <span className="app-location-text">
          <small>{name ? `Merhaba ${name} · Hizmet adresi` : "Hizmet adresi"}</small>
          <strong>{district ? `${district}, İstanbul` : "İstanbul · Tüm ilçeler"}</strong>
        </span>
        <ChevronDown aria-hidden size={18} />
      </button>

      {/* Fotoğraflı ana kart: gerçek iş fotoğrafı, tek cümle vaat, arama ve yapay zekâ girişi. */}
      <div className="app-hero-card">
        <Image alt="" className="app-hero-image" fill priority sizes="(max-width: 1180px) 100vw, 1180px" src={servicePhotos.electrical.src} style={{ objectFit: "cover", objectPosition: "30% 35%" }} />
        <span aria-hidden className="app-hero-shade" />
        <div className="app-hero-content">
          <span className="app-hero-pill"><i aria-hidden />İstanbul genelinde</span>
          <h1 className="app-title" id="app-home-title">Usta kapında.<span> Paran güvende.</span></h1>
          <p className="app-hero-lead">Sabit fiyatlı hizmeti seç, ustanın takviminden saatini al. Ödemen iş bitene kadar FUWU güvencesinde.</p>
          <form action={appRoutes.catalog} aria-label="Hizmet arama" className="app-search" onSubmit={handleSubmit} ref={form} role="search">
            <Search aria-hidden className="app-search-icon" size={20} />
            <label className="sr-only" htmlFor="app-search-input">Hizmet ya da sorun ara</label>
            <input autoComplete="off" enterKeyHint="search" id="app-search-input" list="app-search-options" name="q" placeholder={listening ? "Dinliyorum…" : dictation.transcribing ? "Yazıya çevriliyor…" : "Ne yaptırmak istiyorsun?"} ref={input} type="search" />
            {dictation.supported ? (
              <button aria-label={listening ? "Dinlemeyi durdur" : "Sesle ara"} aria-pressed={listening} className={cn("app-search-mic", listening && "is-listening")} disabled={dictation.transcribing} onClick={listening ? dictation.stop : dictation.start} type="button">
                {dictation.transcribing ? <Loader2 aria-hidden className="animate-spin" size={18} /> : listening ? <Square aria-hidden size={16} /> : <Mic aria-hidden size={18} />}
              </button>
            ) : null}
            <datalist id="app-search-options">{suggestions.map(item => <option key={item} value={item} />)}</datalist>
            {district ? <input name="district" type="hidden" value={district} /> : null}
            <button className="app-search-submit" type="submit">Ara</button>
          </form>
          {dictation.error ? <p className="app-search-error" role="alert">{dictation.error}</p> : null}
          <button className="app-hero-ai" onClick={() => window.dispatchEvent(new CustomEvent("fuwu:open-assistant", { detail: null }))} type="button">
            <Sparkles aria-hidden size={15} />Emin değil misin? Fotoğrafla sor, Fuwi AI bulsun
          </button>
        </div>
      </div>

      <Dialog isOpen={sheetOpen} onClose={closeSheet} title="Hizmet adresin" description="İlçeni seç, sana uygun hizmetleri gösterelim.">
        {districts.length > 10 ? (
          <label className="app-district-search">
            <Search aria-hidden size={18} />
            <span className="sr-only">İlçe ara</span>
            <input autoComplete="off" enterKeyHint="search" onChange={event => setFilter(event.target.value)} placeholder="İlçe ara" type="search" value={filter} />
          </label>
        ) : null}
        {options.length === 0 ? <p className="app-district-empty" role="status">Bu adla bir ilçe bulunamadı.</p> : null}
        <div className="app-district-list" role="listbox" aria-label="İstanbul ilçeleri">
          {options.map(item => {
            const selected = item === district;
            return (
              <button aria-selected={selected} className={cn("app-district-option", selected && "is-selected")} key={item || "all"} onClick={() => choose(item)} role="option" type="button">
                <MapPin aria-hidden size={16} />
                <span>{item || "Tüm İstanbul"}</span>
                {selected ? <Check aria-hidden size={18} /> : null}
              </button>
            );
          })}
        </div>
      </Dialog>
    </section>
  );
}
