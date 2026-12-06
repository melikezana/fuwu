import type { Metadata } from "next";

import { PolicyPage, type PolicySection } from "@/app/_policy/PolicyPage";

export const metadata: Metadata = {
  title: "Hesap ve Veri Silme",
  description: "FUWU hesabını ve kişisel verilerini nasıl sileceğini, neyin silinip neyin yasal süre boyunca saklandığını anlatır.",
  alternates: { canonical: "/hesap-silme" },
};

const sections: PolicySection[] = [
  {
    title: "Hesabını nasıl silersin?",
    body: [
      "FUWU uygulamasında: Hesabım sekmesini aç, en alttaki \"Hesabımı sil\" seçeneğine dokun ve onayla. Hesabın hemen kapatılır.",
      "Web sitesinde: fuwu.com.tr adresinde giriş yap, Hesabım → Ayarlar → Gizlilik ve verilerin bölümünde \"Hesabımı ve verilerimi sil\" seçeneğini kullan.",
      "Uygulamaya ya da hesabına erişemiyorsan, kayıtlı telefon numaran veya e-posta adresinle fuwuhizmet@gmail.com adresine \"Hesap silme talebi\" konulu bir e-posta gönder. Talebin kimlik doğrulamasından sonra en geç 30 gün içinde sonuçlandırılır.",
    ],
  },
  {
    title: "Neler silinir?",
    body: [
      "Ad soyad, telefon numarası ve profil fotoğrafın; kayıtlı adreslerin; favori ustaların; Fuwi sohbetlerin ve bildirimlerin silinir. Bekleyen eski talepler iptal edilir.",
      "Ustaysan profilin yayından kalkar; tanıtım yazın, fotoğrafların, galerin ve çalışma konumun silinir.",
      "Hiç siparişin yoksa giriş hesabın da tamamen silinir. Aynı numarayla daha sonra yeni bir hesap açabilirsin.",
    ],
  },
  {
    title: "Neler saklanır ve ne kadar?",
    body: [
      "Türk Ticaret Kanunu ve Vergi Usul Kanunu gereği tamamlanmış ya da iptal edilmiş siparişlerin, ödeme, iade ve fatura kayıtları yasal saklama süresi boyunca tutulur. Bu durumda giriş hesabın kalıcı olarak kapatılır, yeniden giriş yapılamaz; kayıtlar yalnızca yasal yükümlülükler ve olası uyuşmazlıklar için kullanılır ve süre dolunca silinir.",
      "Güvenlik bildirimleri ve dolandırıcılığı önlemeye yönelik kayıtlar da aynı amaçla, gerekli süre boyunca saklanabilir.",
    ],
  },
  {
    title: "Süren siparişin varsa",
    body: [
      "Onaylanmış, yolda ya da devam eden bir siparişin varsa hesabın silinmeden önce bu siparişin tamamlanması ya da iptal edilmesi gerekir. Böylece ödemen ve ustanın hakkı güvence altında kalır.",
    ],
  },
];

export default async function AccountDeletionInfoPage({ searchParams }: { searchParams: Promise<{ durum?: string }> }) {
  const { durum } = await searchParams;
  return (
    <>
      {durum === "silindi" ? (
        <p role="status" className="commerce-notice" style={{ margin: "1rem auto", maxWidth: "56rem" }}>
          Hesabın silindi. FUWU&apos;yu kullandığın için teşekkür ederiz.
        </p>
      ) : null}
      <PolicyPage
        description="FUWU hesabını uygulamadan ya da web sitesinden dilediğin an silebilirsin. Bu sayfa neyin silindiğini ve neyin yasal süre boyunca saklandığını anlatır."
        sections={sections}
        title="Hesap ve Veri Silme"
        updatedAt="6 Aralık 2026"
      />
    </>
  );
}
