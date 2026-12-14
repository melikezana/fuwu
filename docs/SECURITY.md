# FUWU — Güvenlik (15 Aralık 2026)

- Kimlik: Supabase Auth (e-posta kodu/bağlantı, Google; SMS OTP Netgsm ile). Roller `profiles.role`; admin kontrolü `current_user_is_admin()` veritabanında. İstemci rol değiştiremez (RLS + definer fonksiyonlar).
- Başlıklar: nonce'lu CSP (`strict-dynamic`), HSTS preload, X-Frame DENY, Permissions-Policy (securityheaders.com A+). Aynı-köken zorunluluğu tüm POST'larda; webhook'lar imza doğrular.
- Oran sınırı: kullanıcı/IP bazlı Redis; yapay zekâ için site geneli saatlik bütçe.
- Gizli anahtar: service-role yalnızca sunucuda; statik tarama (`scripts/check-security.mjs`), gitleaks CI, bağımlılık denetimi (high/critical kırar).
- Test: pentest betiği (80 kontrol: IDOR, yetkisiz, dosya sızıntısı, oran sınırı), `test:security` 168, DB zinciri (RLS/politika/definer/indeks).
- Veri: konum yalnızca aktif siparişte, geçmiş yok; mesajlar yalnızca uyuşmazlıkta admin'e açılır ve kaydedilir; hesap silme sayfası; analitik kişisel veri taşımaz.
- Kurucu: Supabase "Leaked password protection" açılmalı; Netgsm/iyzico anahtarları panelden girilir, sohbete yazılmaz.
