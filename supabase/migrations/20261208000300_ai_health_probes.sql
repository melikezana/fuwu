-- Yapay zekâ sağlayıcı sağlığı.
-- Gerçek isteklerin sonucu (yalnızca başarı/başarısızlık ve kısa, sırsız bir neden) mevcut
-- operations_health_checks tablosuna 'ai_anthropic' / 'ai_openai' adlarıyla yazılır. Yazma yolu
-- değişmez: yalnızca service_role'ün çağırabildiği commerce_record_health kullanılır.
-- Anahtar, istek içeriği ya da sağlayıcının ham hata metni saklanmaz (detail en fazla 500 karakter).
alter table public.operations_health_checks drop constraint if exists operations_health_checks_name_check;
alter table public.operations_health_checks add constraint operations_health_checks_name_check
  check (name in ('supabase','schema','google','iyzico','cron','audit','ai_anthropic','ai_openai'));
