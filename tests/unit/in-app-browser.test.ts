import { describe, expect, it } from "vitest";
import { detectInAppBrowser } from "@/lib/browser/in-app";

describe("uygulama-içi tarayıcı tespiti", () => {
  it("WhatsApp, Instagram, Facebook ve Android WebView'i tanır", () => {
    expect(detectInAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 WhatsApp/2.23.20.79")).toBe("WhatsApp");
    expect(detectInAppBrowser("Mozilla/5.0 (Linux; Android 14; SM-S911B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/118.0.0.0 Mobile Safari/537.36 Instagram 300.0.0.0")).toBe("Instagram");
    expect(detectInAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 [FBAN/FBIOS;FBAV/430.0.0]")).toBe("Facebook");
    expect(detectInAppBrowser("Mozilla/5.0 (Linux; Android 13; Pixel 7 Build/TQ3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/116.0.0.0 Mobile Safari/537.36")).toBe("uygulama içi tarayıcı");
  });
  it("Safari, Chrome ve masaüstünü uygulama-içi saymaz", () => {
    expect(detectInAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")).toBeNull();
    expect(detectInAppBrowser("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36")).toBeNull();
    expect(detectInAppBrowser("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")).toBeNull();
    expect(detectInAppBrowser("")).toBeNull();
  });
});
