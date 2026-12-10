export type SmsSendResult = {
  ok: boolean;
  error?: string;
  /** Sağlayıcı hata kodu (ör. Netgsm "30") ya da "network". Kişisel veri içermez; günlüğe yazılabilir. */
  code?: string;
  /** Mesajın gittiği hat: "otp" (öncelikli doğrulama hattı) ya da "sms" (normal). */
  channel?: "otp" | "sms";
};

export type SmsSendOptions = {
  /** Varsayılan metin yerine gönderilecek tam mesaj. */
  message?: string;
  /** Sağlayıcı isteği için üst süre (ms). */
  timeoutMs?: number;
};

export interface SmsProvider {
  sendOtp(phone: string, code: string, options?: SmsSendOptions): Promise<SmsSendResult>;
  /** Bilgilendirme mesajı (ör. ustaya yeni randevu). */
  sendMessage(phone: string, message: string, options?: Pick<SmsSendOptions, "timeoutMs">): Promise<SmsSendResult>;
}
