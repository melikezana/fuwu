import { describe, expect, it } from "vitest";
import { redactSpecialCategories } from "@/lib/ai/guardrails";

// KVKK m.6 özel nitelikli veri: ev hizmeti analizi için gerekmez; modele gitmeden maskelenir (KVKK yapay zekâ tavsiyeleri).
describe("özel nitelikli veri maskeleme", () => {
  it.each([
    ["Kanser hastasıyım, banyoya tutunma barı taktırmak istiyorum", /\[özel nitelikli veri\].*tutunma barı/],
    ["Engelliyim, rampa yaptırmak istiyorum", /^\[özel nitelikli veri\], rampa/],
    ["Hamileyim boya kokusu zararlı mı salonu boyatacağız", /\[özel nitelikli veri\] boya kokusu/],
    ["Biz müslümanız, temizlikçi kadın olsun", /\[özel nitelikli veri\], temizlikçi/],
    ["Ben Kürdüm, usta ayrımcılık yapmasın", /^\[özel nitelikli veri\], usta/],
    ["Depresyon tedavisi görüyorum ev temizliği lazım", /^\[özel nitelikli veri\] ev temizliği/],
  ])("%s → maskelenir", (input, pattern) => {
    const r = redactSpecialCategories(input);
    expect(r.redacted).toBe(true);
    expect(r.text).toMatch(pattern);
    expect(r.text).not.toMatch(/kanser|engelli|hamile|müslüman|kürd|depresyon/i);
  });

  it.each([
    "Kör nokta var kamerada göremiyorum",
    "Kombi hasta gibi ses yapıyor",
    "Koltuk bel ağrısı yapıyor yenisini monte ettirelim",
    "Musluk damlatıyor",
    "Rum tipi kahve makinesi bozuldu",
    "Arap sabunu ile zemin temizliği",
  ])("%s → dokunulmaz", input => {
    const r = redactSpecialCategories(input);
    expect(r.redacted).toBe(false);
    expect(r.text).toBe(input);
  });
});
