import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as authMethods } from "@/app/api/auth/methods/route";
import { GET as callAvailability } from "@/app/api/commerce/orders/[id]/call/route";

// Uygulama yalnızca açık özellikleri gösterir: SMS girişi ve santral araması. Uç noktalar yalnızca açık/kapalı döner,
// hiçbir anahtar, numara ya da sağlayıcı bilgisini sızdırmaz.
describe("uygulama özellik bayrakları", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("SMS sağlayıcısı yokken giriş e-postayla açılır ve gizli bilgi dönmez", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SMS_PROVIDER", "");
    vi.stubEnv("NETGSM_PASSWORD", "gizli-sifre");
    const response = authMethods();
    const body = await response.json();
    expect(body).toEqual({ sms: false, email: true });
    expect(JSON.stringify(body)).not.toMatch(/gizli|netgsm/i);
  });

  it("SMS sağlayıcısı tam kuruluysa telefon girişi açık görünür", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SMS_PROVIDER", "netgsm");
    for (const name of ["NETGSM_USERCODE", "NETGSM_PASSWORD", "NETGSM_HEADER", "SUPABASE_SEND_SMS_HOOK_SECRET"]) vi.stubEnv(name, "x");
    expect(await authMethods().json()).toEqual({ sms: true, email: true });
  });

  it("santral bağlı değilken \"Ara\" gizlenir; yalnızca boolean döner", async () => {
    vi.stubEnv("NETGSM_SANTRAL_USERNAME", "");
    expect(await callAvailability().json()).toEqual({ available: false });
    for (const name of ["NETGSM_SANTRAL_USERNAME", "NETGSM_SANTRAL_PASSWORD", "NETGSM_SANTRAL_TRUNK"]) vi.stubEnv(name, "8501234567");
    const body = await callAvailability().json();
    expect(body).toEqual({ available: true });
    expect(JSON.stringify(body)).not.toMatch(/850/);
  });
});
