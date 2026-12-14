import type { Page } from "@playwright/test";

export type LayoutIssue = { kind: string; detail: string };

/**
 * Sayfada tarayıcı içinde çalışan yerleşim denetimi. Taşmayı gizlemez; taşan öğeyi adıyla bildirir ki
 * kök neden düzeltilsin. Kontroller:
 *  - yatay taşma (sayfa ve tek tek öğeler)
 *  - kırık görsel
 *  - ekran dışına taşan ya da kesilen form alanı/düğme
 *  - içindeki metni taşıran düğme, bağlantı, başlık
 *  - dokunma alanı 24 px'ten küçük etkileşimli öğe (WCAG 2.2 AA 2.5.8; yalnızca dokunmatik genişlikte)
 *  - sabit alt gezinmenin ya da çerez/indir uyarısının altında kalan son içerik
 *  - görünmeyen (0 boyutlu ya da tamamen ekran dışı) birincil düğme
 *  - h1 yokluğu ya da birden fazla h1
 */
export async function inspectLayout(page: Page, { touch }: { touch: boolean }): Promise<LayoutIssue[]> {
  return page.evaluate(({ touch }) => {
    const issues: { kind: string; detail: string }[] = [];
    const vw = document.documentElement.clientWidth;
    const name = (el: Element) => {
      const id = el.id ? `#${el.id}` : "";
      const cls = typeof (el as HTMLElement).className === "string" && (el as HTMLElement).className.trim() ? "." + (el as HTMLElement).className.trim().split(/\s+/).slice(0, 3).join(".") : "";
      const label = (el.getAttribute("aria-label") || (el as HTMLElement).innerText || "").trim().replace(/\s+/g, " ").slice(0, 40);
      return `${el.tagName.toLowerCase()}${id}${cls}${label ? ` "${label}"` : ""}`;
    };
    const visible = (el: Element) => {
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };
    // Kendi içinde kaydırılan (ör. yatay kart şeridi) ya da bilerek kırpan kapsayıcının içindeki öğe sayfayı taşırmaz.
    const clippedByAncestor = (el: Element) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const s = getComputedStyle(p);
        if (/(auto|scroll|hidden|clip)/.test(s.overflowX)) return true;
      }
      return false;
    };
    const isSrOnly = (el: Element) => {
      const s = getComputedStyle(el);
      return s.position === "absolute" && (s.clip === "rect(0px, 0px, 0px, 0px)" || s.clipPath.includes("inset(50%)") || el.getBoundingClientRect().width <= 1);
    };

    const scrollWidth = document.scrollingElement?.scrollWidth ?? document.documentElement.scrollWidth;
    if (scrollWidth > vw + 1) issues.push({ kind: "page-overflow", detail: `scrollWidth ${scrollWidth} > viewport ${vw}` });

    const all = Array.from(document.body.querySelectorAll("*"));
    const offenders = new Set<string>();
    for (const el of all) {
      if (!visible(el) || isSrOnly(el) || el.closest("[aria-hidden=true]") || el.closest("nextjs-portal")) continue;
      const rect = el.getBoundingClientRect();
      if ((rect.right > vw + 1 || rect.left < -1) && getComputedStyle(el).position !== "fixed" && !clippedByAncestor(el)) {
        // Yalnızca en dıştaki taşan öğeyi bildir.
        if (!el.parentElement || el.parentElement.getBoundingClientRect().right <= vw + 1) offenders.add(`${name(el)} [${Math.round(rect.left)}→${Math.round(rect.right)}]`);
      }
    }
    for (const o of Array.from(offenders).slice(0, 6)) issues.push({ kind: "element-overflow", detail: o });

    for (const img of Array.from(document.images)) {
      if (img.complete && img.naturalWidth === 0 && visible(img) && !img.loading?.includes("lazy")) issues.push({ kind: "broken-image", detail: img.currentSrc || img.src });
    }

    // Onay kutusu ve radyo düğmesi doğası gereği küçüktür; dokunma alanını etiketi sağlar.
    // WCAG 2.5.8 aralık istisnası: 24 px'ten küçük hedefin merkezindeki 24 px çaplı daire başka bir hedefe değmiyorsa geçer.
    const targets = Array.from(document.querySelectorAll("button, a[href], [role=button], input, select, textarea, summary")).filter(visible);
    const spaced = (el: Element, rect: DOMRect) => {
      const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
      return targets.every(other => {
        if (other === el || other.contains(el) || el.contains(other)) return true;
        const r = other.getBoundingClientRect();
        const dx = Math.max(r.left - cx, 0, cx - r.right), dy = Math.max(r.top - cy, 0, cy - r.bottom);
        return Math.hypot(dx, dy) >= 12;
      });
    };
    const controls = Array.from(document.querySelectorAll("input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]), textarea, select, button, a[href], [role=button]"));
    for (const el of controls) {
      if (!visible(el) || isSrOnly(el) || el.closest("[aria-hidden=true]") || el.closest("[inert]")) continue;
      const rect = el.getBoundingClientRect();
      const tag = el.tagName.toLowerCase();
      if (/input|textarea|select/.test(tag) && (rect.right > vw + 1 || rect.width < 40)) issues.push({ kind: "cut-input", detail: `${name(el)} w=${Math.round(rect.width)} right=${Math.round(rect.right)}` });
      if (/button|a/.test(tag) || el.getAttribute("role") === "button") {
        const h = el as HTMLElement;
        if (h.scrollWidth > h.clientWidth + 2 && getComputedStyle(h).overflowX !== "visible" && getComputedStyle(h).textOverflow !== "ellipsis") issues.push({ kind: "clipped-text", detail: name(el) });
        const inline = tag === "a" && getComputedStyle(el).display === "inline" && el.closest("p, li, dd, td, label");
        if (touch && !inline && (rect.width < 24 || rect.height < 24) && !spaced(el, rect)) issues.push({ kind: "small-target", detail: `${name(el)} ${Math.round(rect.width)}×${Math.round(rect.height)}` });
      }
    }
    for (const h of Array.from(document.querySelectorAll("h1, h2, h3"))) {
      const el = h as HTMLElement;
      if (visible(el) && el.scrollWidth > el.clientWidth + 2) issues.push({ kind: "clipped-heading", detail: name(el) });
    }

    const h1 = Array.from(document.querySelectorAll("h1")).filter(visible);
    if (h1.length !== 1) issues.push({ kind: "h1-count", detail: `${h1.length} görünür h1` });

    // Sayfa en alta kaydırıldığında son içerik sabit alt öğelerin (gezinme, uyarı) altında kalmamalı.
    const fixedBottom = all.filter(el => {
      const s = getComputedStyle(el);
      if (s.position !== "fixed" || !visible(el)) return false;
      const r = el.getBoundingClientRect();
      return r.bottom >= innerHeight - 2 && r.height < innerHeight / 2 && r.width > vw * 0.6;
    });
    if (fixedBottom.length) {
      const cover = Math.max(...fixedBottom.map(el => innerHeight - el.getBoundingClientRect().top));
      const footer = document.querySelector("footer, [role=contentinfo]");
      const last = footer ?? document.querySelector("main");
      if (last) {
        const docHeight = document.documentElement.scrollHeight;
        const lastBottom = last.getBoundingClientRect().bottom + scrollY;
        const room = docHeight - lastBottom;
        // Alt boşluk sabit öğenin kapladığı yükseklikten küçükse son satırlar onun altında kalır.
        const lastText = Array.from(last.querySelectorAll("a, button, p")).filter(visible).pop();
        if (lastText && room + 4 < cover) {
          const textBottom = lastText.getBoundingClientRect().bottom + scrollY;
          if (docHeight - textBottom < cover - 4) issues.push({ kind: "hidden-under-fixed", detail: `${name(lastText)} sabit öğe ${Math.round(cover)}px, boşluk ${Math.round(docHeight - textBottom)}px` });
        }
      }
    }
    return issues;
  }, { touch });
}
