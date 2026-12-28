import * as Sentry from "@sentry/react-native";

// Crash izleme: DSN yalnızca EAS ortam değişkeninden gelir (EXPO_PUBLIC_SENTRY_DSN). Yoksa kapalı; uygulama aynen çalışır.
// Kişisel veri gönderilmez (sendDefaultPii kapalı); oturum tekrarı ve profil alınmaz.
export const SENTRY_DSN = process.env.EXPO_PUBLIC_SENTRY_DSN?.trim() || "";

export function startMonitoring() {
  if (!SENTRY_DSN) return;
  Sentry.init({
    dsn: SENTRY_DSN,
    sendDefaultPii: false,
    tracesSampleRate: 0.1,
    enableAutoSessionTracking: true,
    beforeSend(event) {
      // Konum ve kimlik bilgisi hata kaydına girmez.
      if (event.user) event.user = { id: event.user.id };
      return event;
    },
  });
}

/** Yakalanmış ama kullanıcıya gösterilmeyen hatalar (API, konum, bildirim) için. DSN yoksa sessiz. */
export function reportError(error: unknown, context?: Record<string, string | number | boolean | null>) {
  if (!SENTRY_DSN) return;
  Sentry.captureException(error, context ? { extra: context } : undefined);
}

export const wrapRoot = Sentry.wrap;
