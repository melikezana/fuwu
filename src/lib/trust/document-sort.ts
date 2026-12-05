// Usta belgelerini tek seferde alıp türlerine ayırır. Sınıflandırma tamamen tarayıcıda, dosya adından yapılır:
// kimlik ve adli sicil gibi hassas belgelerin içeriği hiçbir üçüncü tarafa (yapay zekâ servisi dahil) gönderilmez.
// Adından türü anlaşılamayan dosyayı usta tek dokunuşla doğru türe koyar.

const fold = (value: string) => value.toLocaleLowerCase("tr").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ı/g, "i");

// Sıra önemli: "adli sicil" ile "ticaret sicil" ayrımı için adli sicil önce denenir.
const rules: { code: string; patterns: RegExp[] }[] = [
  { code: "criminal_record", patterns: [/adli/, /sabika/, /criminal/] },
  { code: "identity", patterns: [/kimlik/, /nufus/, /\btc(kn)?\b/, /ehliyet/, /pasaport/, /passport/, /\bid[-_ ]?(card|front|back|on|arka)?\b/] },
  { code: "authorized_service", patterns: [/yetkili/, /yetki[-_ ]?belge/, /authori[sz]ed/] },
  { code: "hygiene", patterns: [/hijyen/, /hygiene/] },
  { code: "business", patterns: [/vergi/, /levha/, /esnaf/, /tacir/, /ticaret/, /oda[-_ ]?kayit/, /faaliyet/, /tax/] },
  { code: "payment_kyc", patterns: [/\biban\b/, /banka/, /hesap[-_ ]?cuzdan/, /kyc/] },
  { code: "qualification", patterns: [/myk/, /ustalik/, /kalfalik/, /diploma/, /sertifika/, /mesleki/, /yeterlilik/, /certificate/] },
];

/** Dosya adından belge türü; tanınmazsa ya da tür bu ustada yoksa null. */
export function guessDocumentType(fileName: string, available: readonly string[]) {
  const name = fold(fileName.replace(/\.[a-z0-9]{2,5}$/i, ""));
  for (const rule of rules) {
    if (available.includes(rule.code) && rule.patterns.some(pattern => pattern.test(name))) return rule.code;
  }
  return null;
}

/** Dosyaları türlerine göre gruplar; tanınmayanlar `unsorted` içinde, seçilme sırasıyla kalır. */
export function sortDocuments<T extends { name: string }>(files: readonly T[], available: readonly string[]) {
  const groups = new Map<string, T[]>();
  const unsorted: T[] = [];
  for (const file of files) {
    const code = guessDocumentType(file.name, available);
    if (code) groups.set(code, [...(groups.get(code) ?? []), file]);
    else unsorted.push(file);
  }
  return { groups, unsorted };
}
