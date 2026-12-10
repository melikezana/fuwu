import { describe, expect, it } from "vitest";
import { ACCOUNT_TERMS_VERSION, cleanFullName } from "@/lib/account/consent";
import { toAsciiSms } from "@/lib/sms/NetgsmSmsProvider";
import { resetSmsHealthMemory, shouldRecordSmsHealth, smsHealthDetail } from "@/lib/sms/health";

describe("telefonla hesap: ad soyad", () => {
  it("boşlukları sadeleştirir, Türkçe ad ve kısa çizgiyi kabul eder", () => {
    expect(cleanFullName("  Ayşe   Nur  Yılmaz-Öztürk ")).toEqual({ ok: true, name: "Ayşe Nur Yılmaz-Öztürk" });
    expect(cleanFullName("Çağrı O'Neil")).toEqual({ ok: true, name: "Çağrı O'Neil" });
  });
  it("veritabanı kuralıyla aynı şeyleri reddeder", () => {
    for (const bad of ["", " A ", "Ali 123", "<b>Ali</b>", "ali@fuwu", "x".repeat(81)]) expect(cleanFullName(bad).ok).toBe(false);
  });
  it("şart sürümü veritabanı biçimine uyar", () => {
    expect(ACCOUNT_TERMS_VERSION).toMatch(/^[A-Za-z0-9._-]{1,40}$/);
  });
});

describe("SMS kodu metni ve sağlık kaydı", () => {
  it("OTP metni Türkçe karakterden arındırılır", () => {
    expect(toAsciiSms("FUWU doğrulama kodun: 123456. Kodu kimseyle paylaşma… “ÇĞİÖŞÜ”")).toBe("FUWU dogrulama kodun: 123456. Kodu kimseyle paylasma... \"CGIOSU\"");
  });
  it("hata kodunu yöneticinin anlayacağı dile çevirir; numara ya da kod içermez", () => {
    expect(smsHealthDetail({ ok: false, code: "30" })).toContain("kullanıcı adı/şifresi");
    expect(smsHealthDetail({ ok: false, code: "999" })).toContain("999");
    expect(smsHealthDetail({ ok: true, channel: "otp" })).toContain("OTP hattından");
    expect(smsHealthDetail({ ok: true, channel: "sms" })).toContain("normal SMS");
  });
  it("aynı sonucu her istekte yazmaz, durum değişince hemen yazar", () => {
    resetSmsHealthMemory();
    expect(shouldRecordSmsHealth(true, 0)).toBe(true);
    expect(shouldRecordSmsHealth(true, 60_000)).toBe(false);
    expect(shouldRecordSmsHealth(false, 61_000)).toBe(true);
    expect(shouldRecordSmsHealth(false, 61_000 + 5 * 60_000)).toBe(true);
  });
});
