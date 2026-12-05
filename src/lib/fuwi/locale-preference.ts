"use client";

import { useCallback, useSyncExternalStore } from "react";
import { parseFuwiLocale, type FuwiLocale } from "@/lib/ai/locale";
import { deviceFuwiLocale } from "@/lib/fuwi/i18n";

// Fuwi dili yalnızca bu tarayıcıda tutulur. Seçim yoksa cihaz dili (TR/EN/AR/RU), o da yoksa Türkçe.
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
  return stored ? parseFuwiLocale(stored) : deviceFuwiLocale(typeof navigator === "undefined" ? undefined : navigator.languages);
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
