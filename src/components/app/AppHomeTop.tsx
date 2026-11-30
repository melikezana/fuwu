"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Check, ChevronDown, Droplets, KeyRound, MapPin, Search, Sparkles, Zap, type LucideIcon } from "lucide-react";
import { useSessionProfile } from "@/components/auth/SessionProfileProvider";
import { Dialog } from "@/components/ui/dialog";
import { useDistrictPreference, withDistrict } from "@/lib/app/district-preference";
import { appRoutes } from "@/lib/constants/navigation";
import { trackFilterUsed } from "@/services/analytics";
import { cn } from "@/lib/utils";

// En sık ihtiyaçlar: tek dokunuşla doğru kategoriye gider.
const quickNeeds: { label: string; category: string; icon: LucideIcon }[] = [
  { label: "Su kaçağı", category: "tesisat", icon: Droplets },
  { label: "Elektrik arızası", category: "elektrik-hizmeti", icon: Zap },
  { label: "Kapıda kaldım", category: "cilingir", icon: KeyRound },
  { label: "Ev temizliği", category: "temizlik", icon: Sparkles },
];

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
          <small>Hizmet adresi</small>
          <strong>{district ? `${district}, İstanbul` : "İstanbul · Tüm ilçeler"}</strong>
        </span>
        <ChevronDown aria-hidden size={18} />
      </button>

      <p className="app-greeting">{name ? `Merhaba ${name}` : "Merhaba"}</p>
      <h1 className="app-title" id="app-home-title">Evde bugün ne lazım?</h1>

      <form action={appRoutes.catalog} aria-label="Hizmet arama" className="app-search" onSubmit={handleSubmit} role="search">
        <Search aria-hidden className="app-search-icon" size={20} />
        <label className="sr-only" htmlFor="app-search-input">Hizmet ya da sorun ara</label>
        <input autoComplete="off" enterKeyHint="search" id="app-search-input" list="app-search-options" name="q" placeholder="Su kaçağı, temizlik, montaj…" type="search" />
        <datalist id="app-search-options">{suggestions.map(item => <option key={item} value={item} />)}</datalist>
        {district ? <input name="district" type="hidden" value={district} /> : null}
        <button className="app-search-submit" type="submit">Ara</button>
      </form>

      <nav aria-label="Sık ihtiyaçlar" className="app-chips">
        {quickNeeds.map(({ label, category, icon: Icon }) => (
          <Link href={withDistrict(`${appRoutes.catalog}?${new URLSearchParams({ category })}`, district)} key={category} prefetch={false}>
            <Icon aria-hidden size={15} />{label}
          </Link>
        ))}
      </nav>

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
