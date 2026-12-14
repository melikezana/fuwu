"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { trackPageView, trackProductFunnel } from "@/services/analytics";

export function PageViewTracker() {
  const pathname = usePathname();
  const search = useSearchParams();

  useEffect(() => {
    trackPageView({
      path: pathname || "/",
      title: document.title,
    });
    // Huni olayları yoldan türetilir (kişisel veri yok): kategori sayfası, hizmet sayfası, usta profili, giriş, ödeme.
    const path = pathname || "/";
    const category = search?.get("category") ?? (path.match(/^\/services\/([^/]+)/)?.[1] ?? null);
    const district = search?.get("district") ?? (path.match(/^\/services\/[^/]+\/([^/]+)/)?.[1] ?? null);
    if (path === "/services" || path.startsWith("/services/")) trackProductFunnel("category_viewed", { category, district, source: "web" });
    else if (/^\/providers\/[^/]+/.test(path)) trackProductFunnel("provider_viewed", { source: "web" });
    else if (path === "/login" && !document.cookie.includes("sb-")) trackProductFunnel("signup_started", { source: "web" });
    else if (path === "/" && search?.get("fuwi") === "1") trackProductFunnel("ai_diagnosis_started", { source: "web" });
  }, [pathname, search]);

  return null;
}
