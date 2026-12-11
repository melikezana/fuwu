# E-postayla kayıt ve giriş kurulumu

Sitede ve uygulamada e-postayla şifresiz giriş vardır. E-postaların herkese ulaşması için Supabase'e bir e-posta
gönderici (SMTP) bağlanmalıdır. Supabase'in hazır göndericisi **yalnızca Supabase ekip üyelerine** mail atar
(`email_address_not_authorized`); müşteri ve ustalara ulaşmaz.

Şifreleri ve anahtarları kimseyle paylaşma; aşağıdaki değerleri doğrudan Supabase paneline sen yaz.

## 1. Gmail ile gönderim (şirket kurulana kadar en hızlısı)

Ücretsizdir; günde yaklaşık 500 e-posta gönderilebilir.

1. `fuwuhizmet@gmail.com` hesabında **2 adımlı doğrulamayı** aç (myaccount.google.com → Güvenlik).
2. Aynı sayfada **Uygulama şifreleri** → ad: `FUWU` → oluştur. 16 haneli şifreyi bir kenara not et.
3. Supabase → Authentication → Emails → **SMTP Settings** → *Enable custom SMTP*:
   - Sender email: `fuwuhizmet@gmail.com`
   - Sender name: `FUWU`
   - Host: `smtp.gmail.com`
   - Port: `465`
   - Username: `fuwuhizmet@gmail.com`
   - Password: 2. adımdaki uygulama şifresi
4. Kaydet. Supabase → Authentication → **Rate Limits** → e-posta sınırını saatte 30'dan ihtiyaca göre (ör. 100) artır.

Şirket ve alan adı e-postası olunca Resend ya da Brevo gibi bir servise geçilebilir (SPF/DKIM ile daha iyi teslim).

## 2. E-posta şablonu (kod + bağlantı)

Uygulamada kullanıcı ister e-postadaki **6 haneli kodu** yazar ister **bağlantıya telefondan** dokunur. Kodun
e-postada görünmesi için Supabase → Authentication → Emails → **Templates** bölümünde *Magic Link* ve
*Confirm signup* şablonlarını şu metinle değiştir:

Konu: `FUWU giriş kodun`

```html
<h2>FUWU giriş kodun</h2>
<p>Kodun: <strong style="font-size:22px;letter-spacing:4px">{{ .Token }}</strong></p>
<p>Ya da giriş yapmak istediğin cihazda bu bağlantıya dokun: <a href="{{ .ConfirmationURL }}">Giriş yap</a></p>
<p>Bu isteği sen yapmadıysan bu e-postayı yok sayabilirsin.</p>
```

## 3. Yönlendirme adresi

Supabase → Authentication → **URL Configuration** → Redirect URLs listesinde şu adres olsun:

- `https://www.fuwu.com.tr/uygulama-giris`

Uygulamadaki e-posta bağlantısı önce bu sayfaya gelir, sayfa uygulamayı (`fuwu://giris`) açar. Bağlantı tek
kullanımlıktır ve yalnızca kodu isteyen telefondaki uygulama oturuma çevirebilir (PKCE).

## Kontrol

1. Siteden kendi e-postanla giriş bağlantısı iste → e-posta 1 dakika içinde gelmeli.
2. Uygulamada Giriş → **E-posta ile devam et** → e-postanı yaz → gelen 6 haneli kodu yaz ya da bağlantıya telefondan dokun.
