"use client";

import { useCallback, useSyncExternalStore } from "react";

// Seçilen ilçe yalnızca bu tarayıcıda, kolaylık için tutulur (sunucuya gönderilmez).
const STORAGE_KEY = "fuwu:district";
const CHANGE_EVENT = "fuwu:district-change";
// Depolama kapalıysa (gizli sekme vb.) seçim bu oturumda bellekte kalır.
let memoryDistrict = "";

function read() {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return memoryDistrict;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Kayıtlı ilçeyi bir kez okur (yalnızca tarayıcıda, etkileşimden sonra açılan bileşenler için). */
export function readDistrictPreference() {
  return typeof window === "undefined" ? "" : read();
}

/** Müşterinin seçtiği İstanbul ilçesi. Liste dışı (eski) bir değer boş sayılır. */
export function useDistrictPreference(validDistricts?: readonly string[]): [string, (district: string) => void] {
  const stored = useSyncExternalStore(subscribe, read, () => "");
  const district = validDistricts && !validDistricts.includes(stored) ? "" : stored;
  const setDistrict = useCallback((next: string) => {
    try {
      if (next) localStorage.setItem(STORAGE_KEY, next);
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      memoryDistrict = next;
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);
  return [district, setDistrict];
}

/** Bir hizmet bağlantısına seçili ilçeyi ekler. */
export function withDistrict(href: string, district: string) {
  if (!district) return href;
  const [path, query = ""] = href.split("?");
  const params = new URLSearchParams(query);
  params.set("district", district);
  return `${path}?${params}`;
}
