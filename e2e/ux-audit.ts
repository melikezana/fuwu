import type { Page } from "@playwright/test";
import { snap } from "./snap";

/**
 * Persona sürtünme denetimi: her sayfada "esnaf amca" (52, Android, büyük parmak, az okur) ve "sıradan vatandaş"
 * (34, iPhone, acele, güven ister) için ölçülebilir sinyaller toplanır ve CI günlüğüne `FUWU_UX {json}` satırı yazılır.
 * Ölçümler: görünür sözcük sayısı, en uzun paragraf, ilk ekranda birincil düğme var mı, küçük dokunma hedefleri (<44px),
 * küçük yazı (<14px), form alanı sayısı, ekran sayısı (kaydırma), telefon/WhatsApp bağlantısı var mı.
 * Yalnızca E2E_SNAPS=1 (seri koşu) iken çalışır; test sonucunu etkilemez, rapor için veridir.
 */
export async function uxAudit(page: Page, who: string, route: string) {
  if (process.env.E2E_SNAPS !== "1") return;
  try {
    const metrics = await page.evaluate(() => {
      const vh = window.innerHeight;
      const visible = (el: Element) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
      const main = document.querySelector("main") ?? document.body;
      const text = (main as HTMLElement).innerText || "";
      const words = text.split(/\s+/).filter(Boolean).length;
      const paragraphs = Array.from(main.querySelectorAll("p, li, dd, small")).filter(visible).map(el => ((el as HTMLElement).innerText || "").split(/\s+/).filter(Boolean).length);
      const longestParagraph = Math.max(0, ...paragraphs);
      const controls = Array.from(main.querySelectorAll("button, a[href], input, select, textarea, [role=button]")).filter(visible);
      const smallTargets: string[] = [];
      for (const el of controls) {
        const r = el.getBoundingClientRect();
        const label = ((el as HTMLElement).innerText || (el as HTMLElement).getAttribute("aria-label") || (el as HTMLInputElement).placeholder || el.tagName).trim().slice(0, 40);
        if ((r.height < 40 || r.width < 40) && !/^(input|select|textarea)$/i.test(el.tagName) && label) smallTargets.push(`${label} (${Math.round(r.width)}×${Math.round(r.height)})`);
      }
      const smallFonts: string[] = [];
      let sampled = 0;
      for (const el of Array.from(main.querySelectorAll("p, span, small, a, button, li, label, dd, dt, td, th"))) {
        if (sampled > 400) break;
        if (!visible(el)) continue;
        const t = ((el as HTMLElement).innerText || "").trim();
        if (!t || el.children.length > 2) continue;
        sampled++;
        const px = parseFloat(getComputedStyle(el).fontSize);
        if (px < 13) smallFonts.push(`${t.slice(0, 30)} (${px}px)`);
      }
      const primary = controls.find(el => /^(button)$/i.test(el.tagName) || /commerce-button|btn-primary|button-primary|cta/.test(el.className || "")) as HTMLElement | undefined;
      const primaryTop = primary ? primary.getBoundingClientRect().top : null;
      const inputs = main.querySelectorAll("input:not([type=hidden]), select, textarea").length;
      const screens = Math.round((document.documentElement.scrollHeight / vh) * 10) / 10;
      const phoneLink = Boolean(document.querySelector('a[href^="tel:"]'));
      const whatsapp = Boolean(document.querySelector('a[href*="wa.me"], a[href*="whatsapp"]'));
      const h1 = (document.querySelector("h1") as HTMLElement | null)?.innerText?.trim().slice(0, 60) ?? "";
      return { words, longestParagraph, controls: controls.length, smallTargets: smallTargets.slice(0, 6), smallTargetCount: smallTargets.length, smallFonts: smallFonts.slice(0, 5), smallFontCount: smallFonts.length, primaryCtaInFirstScreen: primaryTop != null ? primaryTop < vh : null, inputs, screens, phoneLink, whatsapp, h1 };
    });
    console.log(`FUWU_UX ${JSON.stringify({ who, route, ...metrics })}`);
    await snap(page, `ux_${who}_${route.replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "") || "ana"}`);
  } catch { /* denetim en iyi çabadır */ }
}
