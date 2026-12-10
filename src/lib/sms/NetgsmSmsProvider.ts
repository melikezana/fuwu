import type { SmsProvider, SmsSendOptions, SmsSendResult } from "./types";

type NetgsmSmsProviderOptions = {
  header: string;
  password: string;
  usercode: string;
  /** Doğrulama kodları için Netgsm OTP hattı (hızlı, öncelikli). OTP paketi yoksa kapatılabilir. */
  otp?: boolean;
};

/**
 * Netgsm REST v2 (https://api.netgsm.com.tr/sms/rest/v2). Kimlik doğrulama HTTP Basic, gövde JSON.
 * - Doğrulama kodu: /otp hattı. Operatörlerde öncelikli iletilir, saniyeler içinde düşer. Türkçe karakter ve
 *   160 karakter üstü desteklenmez; bu yüzden kod metni ASCII tutulur.
 * - Bilgilendirme (ör. ustaya yeni randevu): /send, Türkçe kodlama ve İYS filtresi "0" (ticari değil).
 */
export const NETGSM_BASE_URL = "https://api.netgsm.com.tr/sms/rest/v2";
const OTP_MAX_LENGTH = 160;
// OTP hattı mesajı hiç almadığında (paket yok, metin uygun değil) normal hatta geçilir. Zaman aşımında geçilmez:
// istek Netgsm'e ulaşmış olabilir ve kullanıcıya iki kod gitmesin.
const OTP_FALLBACK_CODES = new Set(["20", "60"]);

const OTP_ERRORS: Record<string, string> = {
  "20": "mesaj metni OTP hattına uygun değil",
  "30": "kullanıcı adı/şifre hatalı ya da API erişimi kapalı",
  "40": "gönderici başlığı tanımlı değil",
  "41": "gönderici başlığı geçersiz",
  "50": "numara OTP gönderimine uygun değil",
  "51": "numara OTP gönderimine uygun değil",
  "52": "numara OTP gönderimine uygun değil",
  "60": "OTP paketi/kredisi yok",
  "70": "parametre hatası",
  "80": "gönderim sınırı aşıldı",
  "85": "aynı numaraya çok sık gönderim",
};

type NetgsmReply = { code: string; jobId?: string };

export function toAsciiSms(text: string): string {
  const map: Record<string, string> = { ç: "c", Ç: "C", ğ: "g", Ğ: "G", ı: "i", İ: "I", ö: "o", Ö: "O", ş: "s", Ş: "S", ü: "u", Ü: "U", "’": "'", "‘": "'", "“": "\"", "”": "\"", "…": "..." };
  return text.replace(/[çÇğĞıİöÖşŞüÜ’‘“”…]/g, ch => map[ch] ?? ch).replace(/[^\x20-\x7E]/g, "");
}

async function readReply(response: Response): Promise<NetgsmReply> {
  const text = (await response.text()).trim();
  try {
    const body = JSON.parse(text) as { code?: unknown; jobid?: unknown; jobId?: unknown };
    const code = typeof body.code === "string" || typeof body.code === "number" ? String(body.code) : "";
    const jobId = body.jobid ?? body.jobId;
    return { code: code || String(response.status), jobId: typeof jobId === "string" || typeof jobId === "number" ? String(jobId) : undefined };
  } catch {
    // Eski düz metin yanıtı ("00 123456") ya da ağ geçidi hata sayfası.
    return { code: text.split(/\s+/)[0] || String(response.status) };
  }
}

export class NetgsmSmsProvider implements SmsProvider {
  private readonly authorization: string;

  constructor(private readonly options: NetgsmSmsProviderOptions) {
    this.authorization = `Basic ${Buffer.from(`${options.usercode}:${options.password}`).toString("base64")}`;
  }

  private async post(path: "otp" | "send", body: object, timeoutMs: number): Promise<NetgsmReply> {
    const response = await fetch(`${NETGSM_BASE_URL}/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: this.authorization },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    return readReply(response);
  }

  async sendOtp(phone: string, code: string, options: SmsSendOptions = {}): Promise<SmsSendResult> {
    const total = options.timeoutMs ?? 10_000;
    const started = Date.now();
    const message = toAsciiSms(options.message ?? `FUWU dogrulama kodun: ${code}`).slice(0, OTP_MAX_LENGTH);

    if (this.options.otp !== false) {
      try {
        const reply = await this.post("otp", { msgheader: this.options.header, msg: message, no: phone }, Math.max(1500, Math.floor(total * 0.6)));
        if (reply.code === "00") return { ok: true, channel: "otp" };
        if (!OTP_FALLBACK_CODES.has(reply.code)) return { ok: false, code: reply.code, error: `Netgsm OTP gönderimi başarısız (kod ${reply.code}: ${OTP_ERRORS[reply.code] ?? "bilinmeyen hata"}).` };
      } catch (error) {
        return { ok: false, code: "network", error: error instanceof Error ? error.message : "Netgsm OTP isteği tamamlanamadı." };
      }
    }

    const remaining = Math.max(1000, total - (Date.now() - started));
    const sent = await this.sendMessage(phone, message, { timeoutMs: remaining });
    return sent.ok ? { ...sent, channel: "sms" } : sent;
  }

  async sendMessage(phone: string, message: string, options: Pick<SmsSendOptions, "timeoutMs"> = {}): Promise<SmsSendResult> {
    try {
      const reply = await this.post("send", {
        msgheader: this.options.header,
        encoding: "TR",
        // "0": bilgilendirme mesajı; İYS onayı aranmaz. Kampanya/duyuru gönderimi bu yoldan yapılmamalı.
        iysfilter: "0",
        messages: [{ msg: message, no: phone }],
      }, options.timeoutMs ?? 10_000);
      if (reply.code === "00") return { ok: true, channel: "sms" };
      return { ok: false, code: reply.code, error: `Netgsm SMS gönderimi başarısız (kod ${reply.code}: ${OTP_ERRORS[reply.code] ?? "bilinmeyen hata"}).` };
    } catch (error) {
      return { ok: false, code: "network", error: error instanceof Error ? error.message : "Netgsm SMS isteği tamamlanamadı." };
    }
  }
}
