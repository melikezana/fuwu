"use client";

import { useEffect, useRef, useState } from "react";
import { readVoiceLevel } from "@/lib/fuwi/voice-level";

export type FuwiDotState = "idle" | "listening" | "thinking" | "speaking";

/**
 * Fuwi'nin tek görünümü: turuncu bir nokta (ChatGPT'deki ses noktası gibi).
 * Dururken yavaşça nefes alır; dinlerken sesinle büyür; düşünürken atar; konuşurken sesiyle titreşir.
 * Seviye React yeniden çizimi olmadan, her karede yalnızca bir CSS değişkeniyle güncellenir. Hareket azaltma açıksa durağandır.
 */
export function FuwiDot({ state, size = "hero" }: { state: FuwiDotState; size?: "hero" | "inline" | "cursor" }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.style.setProperty("--fuwi-level", "0");
    if ((state !== "listening" && state !== "speaking") || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0, smooth = 0;
    const tick = (now: number) => {
      // Konuşurken sentez sesine erişilemez: sözcük sınırı vuruşlarının altına yumuşak bir dalga eklenir.
      const base = state === "speaking" ? 0.16 + 0.1 * Math.sin(now / 150) + 0.06 * Math.sin(now / 83) : 0.03 + 0.03 * Math.sin(now / 480);
      const goal = Math.min(1, Math.max(0, base + readVoiceLevel(now)));
      smooth += (goal - smooth) * (goal > smooth ? 0.35 : 0.12);
      element.style.setProperty("--fuwi-level", smooth.toFixed(3));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [state]);
  return <span ref={ref} className={`fuwi-dot is-${size}`} data-state={state} aria-hidden />;
}

/**
 * Fuwi'nin yeni cevabı ChatGPT'deki gibi akarak yazılır; sonunda nokta atar. Ekran okuyucu tam metni hemen duyar
 * (görünen akış onlardan gizlidir). Hareket azaltma açıksa metin doğrudan görünür. En fazla ~1,2 sn sürer.
 */
export function RevealText({ text }: { text: string }) {
  const [parts] = useState(() => text.split(/(\s+)/));
  const [shown, setShown] = useState(() => (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? parts.length : 0));
  useEffect(() => {
    if (shown >= parts.length) return;
    const step = Math.max(1, Math.ceil(parts.length / 45));
    const timer = window.setTimeout(() => setShown(count => Math.min(parts.length, count + step)), 26);
    return () => window.clearTimeout(timer);
  }, [parts.length, shown]);
  const done = shown >= parts.length;
  return (
    <>
      <span aria-hidden>{done ? text : parts.slice(0, shown).join("")}</span>
      {!done && <FuwiDot state="thinking" size="cursor" />}
      <span className="sr-only">{text}</span>
    </>
  );
}
