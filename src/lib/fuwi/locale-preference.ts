"use client";

import { useCallback, useSyncExternalStore } from "react";
import { parseFuwiLocale, type FuwiLocale } from "@/lib/ai/locale";

// Fuwi dili yalnızca bu tarayıcıda tutulur. Varsayılan her zaman Türkçe; İngilizce, Arapça ve Rusça kullanıcı seçince açılır
// (tarayıcısı İngilizce olan Türk kullanıcı da Türkçe başlar).
const STORAGE_KEY = "fuwu:fuwi-lang";
const CHANGE_EVENT = "fuwu:fuwi-lang-change";
let memoryLocale = "";

function read(): FuwiLocale {
  let stored = "";
  try {
    stored = localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    stored = memoryLocale;
  }
  return parseFuwiLocale(stored);
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useFuwiLocale(): [FuwiLocale, (locale: FuwiLocale) => void] {
  // Sunucu her zaman Türkçe çizer; tarayıcı kendi seçimine hydration sonrasında geçer.
  const locale = useSyncExternalStore(subscribe, read, () => "tr" as const);
  const setLocale = useCallback((next: FuwiLocale) => {
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      memoryLocale = next;
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);
  return [locale, setLocale];
}
