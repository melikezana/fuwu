// Fuwi'nin konuştuğu diller: Türkçe (varsayılan), İngilizce, Arapça, Rusça.
// Ses tanıma ve yapay zekâ yanıtları bu dille yapılır; kategori ve aciliyet kodları dilden bağımsızdır.
export const FUWI_LOCALES = ["tr", "en", "ar", "ru"] as const;
export type FuwiLocale = (typeof FUWI_LOCALES)[number];

export function parseFuwiLocale(value: unknown): FuwiLocale {
  const code = String(value ?? "").trim().toLowerCase().slice(0, 2);
  return (FUWI_LOCALES as readonly string[]).includes(code) ? (code as FuwiLocale) : "tr";
}

const languageNames: Record<FuwiLocale, string> = { tr: "Türkçe", en: "İngilizce (English)", ar: "Arapça (العربية)", ru: "Rusça (Русский)" };

/** Yapay zekâya yanıt dili talimatı: kullanıcıya görünen tüm metin alanları seçilen dilde yazılır. */
export function localeInstruction(locale: FuwiLocale) {
  if (locale === "tr") return "";
  return `\n\nYanıt dili: Kullanıcı ${languageNames[locale]} konuşuyor. JSON içindeki kullanıcıya görünen tüm metin alanlarını (summary, likelyIssue, safetyTips, followUpQuestions, emergencyMessage ve diğer açıklamalar) ${languageNames[locale]} yaz. Kategori, aciliyet ve diğer kod alanları şemadaki gibi kalır. Hizmet ve usta adlarını çevirme.`;
}

/** Yapay zekâ acil mesajı yazmadığında gösterilen güvenlik uyarısı (seçilen dilde). */
export const emergencyDefault: Record<FuwiLocale, string> = {
  tr: "Güvenliyse enerji veya su kaynağını kapat, bölgeden uzaklaş ve uygun acil hizmete başvur. Normal rezervasyon bu durum için ana çözüm değildir.",
  en: "If it is safe, shut off the power or water, move away from the area and call the emergency services (112). A normal booking is not the right first step here.",
  ar: "إن كان ذلك آمنًا فأغلق مصدر الكهرباء أو الماء، وابتعد عن المكان واتصل بخدمات الطوارئ (112). الحجز العادي ليس الحل الأول هنا.",
  ru: "Если это безопасно, отключите электричество или воду, отойдите от места и позвоните в экстренные службы (112). Обычный заказ здесь не первое решение.",
};
