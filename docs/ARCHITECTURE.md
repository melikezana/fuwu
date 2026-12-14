# FUWU — Mimari (15 Aralık 2026)

- **Web:** Next.js 16 (App Router, Server Actions + route handlers), TypeScript, Tailwind + ortak CSS belirteçleri (`src/styles/globals.css`). Vercel `sin1`. Tüm API `withCommerceApi` (aynı-köken, gövde sınırı, istek kimliği, hata sınıflandırma).
- **Veri:** Supabase Postgres 17. Her tabloda RLS + açık politika; para `*_minor` tam sayı kuruş. İş kuralları SQL fonksiyonlarında (`commerce_place_order`, `commerce_transition_order` durum makinesi, `trust_*` güven RPC'leri, `commerce_propose_extra`). SECURITY DEFINER yüzeyi `docs/security/security-definer-matrix.json` ile birebir doğrulanır. Sunucuya kapalı tablolar (`order_presence`, `provider_passkeys`, `order_*_verifications`, `product_events`, `order_reminders`) yalnızca service_role ile yazılır.
- **Güven katmanı:** belgeyle yayın incelemesi → yola çıkış Face ID (WebAuthn, `order_depart_verifications`) → canlı konum (`order_presence`, yalnızca aktif siparişte) → kapıda Face ID + 6 haneli kapı kodu (iki taraf yan yana) → iki taraflı tamamlama onayı → ek iş onayı (`order_scope_changes`). Rescue: `cancelled_by`.
- **Bildirim:** Expo Push + Web Push (`src/services/notifications/push.ts`), Netgsm SMS (anahtar girilince), 1 saat hatırlatma pg_cron → `/api/cron/order-reminders`.
- **Yapay zekâ:** Fuwi (`/api/ai-assistant/analyze`): bilgi tabanı (`src/lib/ai/fuwu-knowledge.ts`) önce, model sonra; şema doğrulama, enjeksiyon koruması, saatlik bütçe, kural tabanlı yedek. Modelin veritabanı yetkisi yok.
- **Mobil:** Expo SDK 58 müşteri uygulaması (`mobil-uygulama` dalı); usta web panelini kullanır.
- **Analitik:** `product_events` (kişisel veri yok) → `admin_founder_metrics`; GA/Meta yalnızca çerez onayıyla.
- **Ödeme:** kapıda nakit/IBAN; iyzico sandbox korunur, canlı kapalı (şirket yok). Eski finans tabloları değiştirilmez.
