# FUWU — Test Stratejisi

Kapılar (CLAUDE.md): lint, typecheck, unit (494), integration (524), security (168), mock (77), migration zinciri (3 mod, 76 DB kontrolü), build, pentest (80), http guard (23), kalite (14 genişlik × Chromium/Firefox/WebKit; yerleşim, konsol/hydration, CLS, bağlantı/görsel, WCAG 2.1 AA, görsel regresyon), e2e (45+; müşteri/usta/admin; seri + 2 işçi, izole yerel Supabase).

Kurallar: başarısız test silinmez/atlanmaz; PASS/FAIL/BLOCKED/N/A ayrı; mock testi gerçek cihaz testi gibi raporlanmaz; her kritik değişiklik regresyon testi taşır (para, yetki, durum, kimlik, yapay zekâ, DB). Görsel temel yalnızca CI'da (`ui-baseline.yml`, `gorsel-temel/**`).

Yerelde Firefox/WebKit indirilemez → CI; CrUX/alan verisi BLOCKED (trafik yok).
