import { describe, expect, it } from "vitest";
import { etaMinutes, haversineMeters, pickZoom, project, stageFor } from "@/components/commerce/ProviderLiveMap";

const kadikoy = { lat: 40.9875, lng: 29.0286 };
const moda = { lat: 40.9806, lng: 29.0253 };

describe("canlı harita yardımcıları", () => {
  it("Kadıköy–Moda arası mesafeyi gerçekçi hesaplar", () => {
    const m = haversineMeters(kadikoy, moda);
    expect(m).toBeGreaterThan(750);
    expect(m).toBeLessThan(900);
  });
  it("Web Mercator izdüşümü karo ızgarasıyla uyumludur", () => {
    const p = project({ lat: 0, lng: 0 }, 1);
    expect(p.x).toBeCloseTo(256);
    expect(p.y).toBeCloseTo(256);
  });
  it("iki nokta dar ekranda birlikte görünecek ölçeği seçer", () => {
    const z = pickZoom(kadikoy, moda);
    const a = project(kadikoy, z), b = project(moda, z);
    expect(Math.abs(a.x - b.x)).toBeLessThanOrEqual(220);
    expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(170);
    expect(pickZoom(kadikoy, null)).toBe(16);
  });
  it("Martı gibi aşamalar: 1 km içinde yaklaşıyor, 200 m içinde kapıda", () => {
    expect(stageFor(1500)).toBe("way");
    expect(stageFor(900)).toBe("near");
    expect(stageFor(150)).toBe("door");
  });
  it("varış süresini en az 1 dakika olarak tahmin eder", () => {
    expect(etaMinutes(null)).toBeNull();
    expect(etaMinutes(50)).toBe(1);
    expect(etaMinutes(3300)).toBe(13);
  });
});
