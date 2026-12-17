import type { Page } from "@playwright/test";

/**
 * Sanal kutu kanıtı: kritik anlarda telefon boyutunda küçük bir ekran görüntüsü CI günlüğüne base64 olarak yazılır
 * (artefakt indirmesi olmayan ortamlar için). Yalnızca sentetik veriyle, izole Supabase'de çalışır.
 */
export async function snap(page: Page, label: string) {
  if (process.env.E2E_SNAPS !== "1") return;
  try {
    const buffer = await page.screenshot({ type: "jpeg", quality: 45, fullPage: false });
    console.log(`FUWU_SNAP ${label.replace(/\s+/g, "_")} ${buffer.toString("base64")}`);
  } catch { /* görüntü alınamazsa test etkilenmez */ }
}
