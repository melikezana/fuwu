import * as Sentry from "@sentry/nextjs";

type LogContext = Record<string, unknown>;

const redactedValue = "[redacted]";
const sensitiveKeyPattern =
  /(^key$|password|secret|token|authorization|cookie|api[_-]?key|anon[_-]?key|service[_-]?role|private|env|phone|whatsapp|email|e[_-]?mail)/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sanitizeString(value: string) {
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    const [name, domain] = value.split("@");
    return `${name.slice(0, 2)}...${redactedValue}@${domain}`;
  }

  const digits = value.replace(/\D/g, "");

  if (digits.length >= 10 && digits.length <= 14) {
    return `${digits.slice(0, 3)}...${redactedValue}${digits.slice(-2)}`;
  }

  if (value.length > 160) {
    return `${value.slice(0, 24)}...${redactedValue}`;
  }

  if (/^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/.test(value)) {
    return `${value.slice(0, 10)}...${redactedValue}`;
  }

  return value;
}

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (depth > 4) {
    return "[max-depth]";
  }

  if (value instanceof Error) {
    return {
      message: sanitizeString(value.message),
      name: value.name,
    };
  }

  if (typeof value === "string") {
    return sanitizeString(value);
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, depth + 1));
  }

  if (!isRecord(value)) {
    return value;
  }

  return Object.entries(value).reduce<LogContext>((safeContext, [key, entryValue]) => {
    safeContext[key] = sensitiveKeyPattern.test(key)
      ? redactedValue
      : sanitizeValue(entryValue, depth + 1);

    return safeContext;
  }, {});
}

function createLogPayload(context?: LogContext) {
  if (!context) {
    return undefined;
  }

  return sanitizeValue(context);
}

function canLogToConsole() {
  return process.env.NODE_ENV !== "production";
}

// Günlük mesajı koddan gelir ama hata metinleri kullanıcı verisi taşıyabilir: metin içindeki e-posta,
// telefon ve jeton benzeri parçalar maskelenir; mesajın geri kalanı okunur kalır.
function sanitizeMessage(message: string) {
  return message
    .replace(/[^\s@"'<>]+@[^\s@"'<>]+\.[^\s@"'<>]+/g, redactedValue)
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, redactedValue)
    .replace(/\+?\d[\d\s().-]{8,}\d/g, (match) => (match.replace(/\D/g, "").length >= 10 ? redactedValue : match))
    .slice(0, 500);
}

// Uyarı ve hatalar üretimde de sunucu günlüğüne (Vercel) düşer: Sentry DSN tanımlı değilse ya da
// Sentry'ye ulaşılamazsa sorun görünmez kalmasın. Yük her zaman maskelenir (telefon, e-posta, anahtar).
function writeConsole(level: "warn" | "error", message: string, context?: LogContext) {
  const payload = createLogPayload(context);
  if (canLogToConsole()) {
    console[level](`[FUWU] ${message}`, payload ?? "");
    return;
  }
  try {
    console[level](JSON.stringify({ level, message: `[FUWU] ${message}`, context: payload ?? null }));
  } catch {
    console[level](`[FUWU] ${message}`);
  }
}

function captureWarning(message: string, context?: LogContext) {
  try {
    Sentry.captureMessage(message, {
      extra: createLogPayload(context) as LogContext | undefined,
      level: "warning",
    });
  } catch {
    // Monitoring must never break the application logger.
  }
}

function captureError(error: unknown, context?: LogContext) {
  try {
    const extra = createLogPayload(context) as LogContext | undefined;

    if (error instanceof Error) {
      Sentry.captureException(error, { extra });
      return;
    }

    Sentry.captureMessage(String(error), {
      extra,
      level: "error",
    });
  } catch {
    // Monitoring must never break the application logger.
  }
}

export function logInfo(message: string, context?: LogContext) {
  if (!canLogToConsole()) {
    // TODO: Send sanitized breadcrumbs to Sentry when production monitoring is enabled.
    return;
  }

  console.info(`[FUWU] ${message}`, createLogPayload(context) ?? "");
}

export function logWarn(message: string, context?: LogContext) {
  captureWarning(message, context);
  writeConsole("warn", sanitizeMessage(message), context);
}

export function logError(error: unknown, context?: LogContext) {
  captureError(error, context);
  writeConsole("error", sanitizeMessage(error instanceof Error ? error.message : String(error)), context);
}
