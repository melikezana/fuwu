import { isSafeInternalPath } from "@/lib/security/safeRedirect";

/** Uygulamadan siteye giriş yapmış geçişte yalnızca bu panel sayfalarına gidilebilir. */
const ALLOWED = ["/provider-dashboard", "/orders", "/account", "/usta-is"];

export function safeHandoffPath(value: unknown) {
  if (typeof value !== "string" || value.length > 200 || !isSafeInternalPath(value)) return null;
  const path = value.split(/[?#]/)[0];
  return ALLOWED.some(prefix => path === prefix || path.startsWith(`${prefix}/`)) ? value : null;
}
