export type SecurityHeader = {
  key: string;
  value: string;
};

// Disposable CLI stacks can use a free port while another developer stack runs.
// Keep production CSP unchanged and accept only a literal loopback development URL.
function localSupabaseOrigin() {
  if (process.env.NODE_ENV === "production") return "";
  try {
    const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321");
    return url.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) && !url.username && !url.password ? url.origin : "";
  } catch { return ""; }
}
const localSupabase = localSupabaseOrigin();
const localSupabaseHttpSources = localSupabase ? ` ${localSupabase}` : "";
const localSupabaseConnectSources =
  process.env.NODE_ENV === "production"
    ? ""
    : `${localSupabaseHttpSources}${localSupabase ? ` ${localSupabase.replace("http:", "ws:")}` : ""}`;
const developmentEvalSource =
  process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'";
const wasmEvalSource = " 'wasm-unsafe-eval'";
const sentryConnectSources = process.env.NEXT_PUBLIC_SENTRY_DSN ? " https://*.ingest.sentry.io https://*.ingest.de.sentry.io" : "";
const metaPixelConnectSources = " https://*.facebook.com https://*.facebook.net";
const metaPixelImageSources = " https://*.facebook.com https://*.facebook.net";
const metaPixelScriptSources = " https://connect.facebook.net";

function compactContentSecurityPolicy(directives: string[]) {
  return directives.join("; ").replace(/\s{2,}/g, " ").trim();
}

export function createContentSecurityPolicyHeaderValue(nonce: string, requestOrigin?: string) {
  let isHttpLoopback = false;
  if (requestOrigin) {
    try {
      const url = new URL(requestOrigin);
      isHttpLoopback = url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    } catch { /* Unknown origins retain the HTTPS upgrade policy. */ }
  }
  const nonceSource = `'nonce-${nonce}'`;
  const contentSecurityPolicyDirectives = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    `script-src 'self' ${nonceSource} 'strict-dynamic'${metaPixelScriptSources}${wasmEvalSource}${developmentEvalSource}`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    `img-src 'self' data: blob: https://*.supabase.co https://lh3.googleusercontent.com https://tile.openstreetmap.org${metaPixelImageSources}${localSupabaseHttpSources}`,
    `connect-src 'self' blob: https://*.supabase.co wss://*.supabase.co${metaPixelConnectSources}${sentryConnectSources}${localSupabaseConnectSources}`,
    "form-action 'self' https://*.supabase.co https://accounts.google.com",
    "frame-src 'self' https://*.supabase.co https://accounts.google.com",
    "frame-ancestors 'none'",
    // Safari also upgrades loopback assets; local HTTP has no TLS endpoint.
    ...(isHttpLoopback ? [] : ["upgrade-insecure-requests"]),
  ];

  return compactContentSecurityPolicy(contentSecurityPolicyDirectives);
}

export const contentSecurityPolicyHeaderPlaceholder =
  createContentSecurityPolicyHeaderValue("{{nonce}}");

export const recommendedSecurityHeaders: SecurityHeader[] = [
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    key: "X-Frame-Options",
    value: "DENY",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    // Konum (iki taraflı sipariş doğrulaması) ve mikrofon (sesli komut) yalnızca FUWU'nun kendi sayfalarına açıktır;
    // gömülü üçüncü taraf çerçeveler bunları kullanamaz. "()" bu özellikleri sitede tamamen kapatıyordu.
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(self), geolocation=(self), payment=(), usb=()",
  },
];

export const recommendedContentSecurityPolicy: SecurityHeader = {
  key: "Content-Security-Policy",
  value: contentSecurityPolicyHeaderPlaceholder,
};

export const productionSecurityHeaders = [
  ...recommendedSecurityHeaders,
];
