# SMS doğrulama kodları: NetGSM kurulumu

Uygulamada ve sitede hesap telefon numarasıyla açılır (Martı TAG mantığı): numara → SMS kodu → ad soyad → başla.
Şifre yok. Supabase kodu kendisi üretir ve doğrular; gönderimi `/api/auth/sms-hook` kancası NetGSM ile yapar. Kanca:

- Supabase imzasını (Standard Webhooks) doğrular; imzasız istek SMS göndermez.
- Yalnızca Türkiye cep numaralarına (+90 5xx) gönderir. Yurt dışı numaralara gönderim reddedilir (SMS pompalama koruması).
- Aynı numaraya 15 dakikada en fazla 5, günde en fazla 15 kod gönderir.
- Kodu önce NetGSM **OTP hattından** (REST v2 `/sms/rest/v2/otp`) gönderir: operatörde öncelikli, saniyeler içinde düşer.
  OTP paketi yoksa (NetGSM kod 60) aynı kodu normal hattan (`/sms/rest/v2/send`) gönderir. Zaman aşımında ikinci kod göndermez.
- Canlıda NetGSM ayarlı değilse "gönderildi" demez, hata döner.
- Her sonucu yönetici paneline yazar: Admin › Pazar yeri › Sistem sağlığı › "SMS doğrulama kodu · Netgsm" (numara ve kod yazılmaz).

NetGSM açıldığında ödemesi doğrulanan her siparişte ustaya bir kez "Yeni randevun var" SMS'i de gider
(hizmet, gün-saat ve ilçe; müşterinin adı, telefonu veya açık adresi yazılmaz). Bu mesajlar bilgilendirme
sayılır (İYS filtresi "0"). Kapatmak için Vercel'e `ORDER_SMS_ENABLED=false` ekle.

## 1. NetGSM

1. NetGSM hesabı aç. Şirket kurulana kadar şahıs aboneliği yeterli.
2. SMS başlığı (gönderici adı): şirket evrakı gelene kadar NetGSM'in verdiği numara başlığını (850…) kullanabilirsin;
   `FUWU` başlığı şirket kurulunca onaylatılır. Başlık değişince yalnızca `NETGSM_HEADER` güncellenir.
3. **OTP SMS paketi** al (doğrulama kodları için hızlı hat). Almazsan Vercel'e `NETGSM_OTP=off` ekle; kodlar normal hattan gider.
4. Ayarlar › API işlemleri: bir **API alt kullanıcısı** oluştur, API erişimini aç. **IP kısıtı koyma** (Vercel'in IP'si sabit değil).

## 2. Vercel › Settings › Environment Variables (Production)

| Değişken | Değer |
| --- | --- |
| `SMS_PROVIDER` | `netgsm` |
| `NETGSM_USERCODE` | NetGSM API kullanıcı kodu |
| `NETGSM_PASSWORD` | NetGSM API şifresi |
| `NETGSM_HEADER` | Onaylı SMS başlığı |
| `NETGSM_OTP` | (isteğe bağlı) OTP paketi yoksa `off` |
| `SUPABASE_SEND_SMS_HOOK_SECRET` | 3. adımda Supabase'in ürettiği anahtar |

Değişkenleri ekledikten sonra Vercel'de yeniden deploy et. Sitede /login sayfasında "Telefon" sekmesi ancak
bu değerler tamsa görünür.

## 3. Supabase › Authentication

1. **Sign In / Providers › Phone**: aç. "Enable phone confirmations" açık kalsın.
   SMS provider alanına bir şey girmen gerekmez; gönderimi kanca yapar.
2. **Hooks › Send SMS**: Hook type **HTTPS**, URL `https://www.fuwu.com.tr/api/auth/sms-hook`.
   **Generate secret** ile anahtar üret, `v1,whsec_...` değerinin tamamını Vercel'e `SUPABASE_SEND_SMS_HOOK_SECRET` olarak ekle.
   Kancayı etkinleştir.
3. **Rate Limits › SMS**: varsayılan saatte 30 SMS'tir; tüm proje için geçerli. Lansmanda en az 300 yap.
   Numara başına sınır zaten kancada var.
4. **Sign In / Providers › Phone › Test phone numbers**: App Store / Google Play incelemesi için bir test numarası
   ekle (ör. `905000000000=123456`). Bu numaraya SMS gitmez; kod sabittir. İnceleme notuna numarayı ve kodu yaz.
5. **Phone › SMS OTP Expiry**: 300 saniye (varsayılan 60 sn kısa; kod gelene kadar süre dolabilir). **OTP Length**: 6 (uygulama ve site 6 hane bekler).

## 4. Deneme

Uygulamadan ya da siteden kendi numaranla giriş yap. Kod 10 saniye içinde gelmeli; iPhone'da klavyenin üstünde
kendiliğinden önerilir. Gelmezse:

- Admin › Sistem sağlığı › "SMS doğrulama kodu · Netgsm" satırı nedeni Türkçe yazar (şifre hatalı, başlık tanımsız, paket bitti…).
- Vercel › Logs'ta `/api/auth/sms-hook`: 401 imza/anahtar uyumsuz, 503 eksik ayar, 502 NetGSM hatası (kodu logda).
- NetGSM panelinde gönderim raporunu kontrol et (başlık onayı ve bakiye).

## 5. Mevcut e-posta/Google hesapları

Telefonla giriş, numarası doğrulanmış hesaba girer. E-posta ya da Google ile açılmış bir hesap (ör. onaylı ustalar)
önce eski yöntemle girip **Hesabım › Telefonunu doğrula** adımını yapmalı; bundan sonra aynı hesaba numarayla da girilir.
Doğrulanmamış numarayla giriş yeni, boş bir hesap açar.
