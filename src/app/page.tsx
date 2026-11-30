import type { Metadata } from "next";
import { AppHome } from "@/components/app/AppHome";
import { createPageMetadata, seoConfig } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = createPageMetadata({
  title: seoConfig.defaultTitle,
  description: seoConfig.defaultDescription,
  path: "/",
  keywords: [
    "İstanbul tesisatçı",
    "İstanbul elektrikçi",
    "ev temizliği",
    "FUWU Hizmet",
  ],
});

export default function Home() {
  return <AppHome />;
}
