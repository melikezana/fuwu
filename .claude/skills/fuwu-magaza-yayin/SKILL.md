---
name: fuwu-magaza-yayin
description: FUWU Expo uygulamasını EAS ile derleyip App Store / Google Play'e gönderme ve OTA güncelleme akışı. Kurucu Expo/Apple/Google'a kendisi giriş yapar; build/submit yalnızca kurucu onayıyla.
---
Dal: `mobil-uygulama`. Kimlik: `tr.com.fuwu.app`, slug `fuwu`, `eas.json` profilleri development / preview / production (`autoIncrement`, `appVersionSource: remote`). Şifre, anahtar, kod sohbette istenmez; kurucu kendi girer.

**Bir kez (kurucu)**: Apple Developer Program + App Store Connect'te uygulama kaydı (bundle ID eşleşmeli) · Google Play Console · `npx eas-cli@latest login` · ikon ve ekran görüntüleri hazır (`fuwu-magaza-aso`).

1. **Telefonda dene**: `npx expo start` → QR → Expo Go (native modül eklendiyse `eas build --profile development`). `docs/MOBILE_SMOKE.md` listesini gerçek cihazda geç; PASS/FAIL cihaz ve sürümle yazılır.
2. **Yayın öncesi kapı**: `npx tsc --noEmit`, `npx expo lint`, `npx expo-doctor`; `app.json` sürüm ve izin metinleri; Sentry DSN; `EXPO_PUBLIC_*` içinde gizli değer yok; sahte veri yok.
3. **Derle** (kurucu onayı sonrası): `npx eas-cli@latest build -p ios --profile production` ve `-p android --profile production`. İlk çalıştırma Expo ve Apple girişine durur — kurucu girer; ajan bekler, neye tıklanacağını söyler.
4. **Gönder**: `npx eas-cli@latest submit -p ios` / `-p android` → TestFlight ve Play iç test. Mağaza formu `docs/STORE_SUBMISSION.md` metinleriyle; inceleme notu + test hesabı.
5. **Güncelleme**: değişikliği anlat → telefonda kontrol → sürüm yükselt → build + submit. Yalnızca JavaScript değişen sürümler `eas update` ile mağaza incelemesi olmadan çıkabilir; native değişiklik (izin, modül, SDK) yeni build ister.
6. **Yedek ve kayıt**: her yayından sonra `mobil-yedek-YYYY-MM-DD-<ad>` dalı; `docs/STORE_SUBMISSION.md` durum satırı; kuruca sürüm, build numarası, kanal, bilinen eksikler.
"Yayımlandı" yalnızca mağazada görünür olunca yazılır; gönderildi ≠ yayımlandı.
