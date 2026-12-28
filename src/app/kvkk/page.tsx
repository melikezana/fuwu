import type { Metadata } from "next";
import { PolicyPage, type PolicySection } from "@/app/_policy/PolicyPage";
import { LAUNCH_INTEREST_NOTICE, LAUNCH_MARKETING_CONSENT, PROVIDER_APPLICATION_NOTICE, type LegalNotice } from "@/lib/legal/notices";

// Formlarda açılan metinle birebir aynı içerik; sürüm satırı hangi metnin okunduğunu belgelemek içindir.
function noticeSection(notice: LegalNotice): PolicySection {
  return {
    id: notice.id,
    title: notice.title,
    body: [...notice.sections.flatMap(section => section.body.map((paragraph, index) => index === 0 ? `${section.title}: ${paragraph}` : paragraph)), `Sürüm: ${notice.version} · Güncelleme: ${notice.updated}`],
  };
}

export const metadata: Metadata = {
  title: "KVKK Aydınlatma Metni",
  description:
    "FUWU kullanıcıları ve usta başvuru sahipleri için KVKK kapsamında bilgilendirme metni.",
};

const sections: PolicySection[] = [
  noticeSection(LAUNCH_INTEREST_NOTICE),
  {
    id: "marketing-consent",
    title: LAUNCH_MARKETING_CONSENT.title,
    body: [...LAUNCH_MARKETING_CONSENT.body, `Onay beyanı: "${LAUNCH_MARKETING_CONSENT.statement}" Sürüm: ${LAUNCH_MARKETING_CONSENT.version}.`],
  },
  noticeSection(PROVIDER_APPLICATION_NOTICE),
  {
    title: "Veri sorumlusu ve kapsam",
    body: [
      "Bu metin, FUWU hizmet pazaryeri deneyimini kullanan müşteriler, ziyaretçiler ve usta başvuru sahipleri için kişisel verilerin hangi amaçlarla işlendiğini açıklar.",
      "FUWU; kullanıcıların hizmet arama, usta profillerini inceleme, randevu planlama ve hizmet satın alma ve usta başvurusu yapma süreçlerinde paylaştığı verileri yalnızca meşru ve sınırlı amaçlarla işlemeyi hedefler.",
    ],
  },
  {
    title: "İşlenen kişisel veriler",
    body: [
      "Ad soyad, telefon numarası, e-posta adresi, hizmet kategorisi, hizmet bölgesi, başvuru açıklamaları, talep detayları ve iletişim tercihleri işlenebilir.",
      "Usta başvurularında deneyim, ekipman bilgisi, çalışma uygunluğu, referans bağlantısı ve isteğe bağlı profil görseli gibi mesleki bilgiler de değerlendirilebilir.",
    ],
  },
  {
    title: "Konum verisi (sipariş doğrulaması)",
    body: [
      "Aktif bir siparişte, kapı kodunun yalnızca usta ile müşteri yan yana olduğunda üretilmesi ve işin bitişinin iş adresinde onaylanması için müşterinin ve ustanın cihaz konumu işlenir. Bu işleme, hizmet sözleşmesinin güvenli ifası ve dolandırıcılığın önlenmesi amacıyla yapılır.",
      "Konum yalnızca sipariş aktifken ve sipariş ekranı açıkken, kullanıcının cihaz izniyle alınır. Her taraf için yalnızca son konum tutulur; konum geçmişi veya rota kaydedilmez. Karşı tarafa koordinat değil, yalnızca aradaki mesafe gösterilir.",
      "Usta \"yola çıktım\" dedikten sonra, kapıya gelene kadar ustanın konumu yalnızca o siparişin müşterisine haritada gösterilir. Müşterinin koordinatı ustaya hiçbir zaman gösterilmez; usta yalnızca sipariş adresini ve aradaki mesafeyi görür.",
      "Haritanın arka plan görüntüleri OpenStreetMap Vakfı'nın harita sunucularından yüklenir. Bu sırada tarayıcınız, internet bağlantısının teknik gereği olarak IP adresinizle birlikte yalnızca gösterilen bölgenin harita parçalarını ister; sipariş, kimlik veya iletişim bilgisi bu sunuculara gönderilmez.",
      "Sipariş tamamlandığında, iptal edildiğinde ya da başka bir nedenle aktif durumdan çıktığında konum kayıtları silinir. Denetim kayıtlarında yalnızca doğrulama adımı ve mesafe saklanır.",
    ],
  },
  {
    title: "Konumla yakın usta bulma ve adres doldurma",
    body: [
      "Fuwi'de veya sipariş adımında \"Konumumu kullan\" dediğinizde, size en yakın ustaları sıralamak ve ilçe ile adres satırını kolayca doldurmak için cihaz konumunuz anlık olarak kullanılır; koordinatlarınız sunucuda saklanmaz. Konum izni yalnızca bu düğmeye dokunduğunuzda istenir; izin vermezseniz ilçeyi listeden seçebilirsiniz.",
      "Adres önerisi için konumunuz yaklaşık 100 metreye yuvarlanarak FUWU sunucusu üzerinden OpenStreetMap Vakfı'nın adres hizmetine (Nominatim) iletilir; bu istekte kimlik, iletişim veya sipariş bilgisi gönderilmez. Son konumunuz yalnızca kendi cihazınızda tutulur.",
      "Siparişte konumdan adres seçerseniz bu nokta yalnızca siparişin canlı takip haritası ve ustanın yol tarifi için saklanır, sipariş bittiğinde silinir. Ustanın çalışma noktası müşteriye hiçbir zaman gösterilmez; yalnızca 100 metreye yuvarlanmış yaklaşık uzaklık gösterilir.",
    ],
  },
  {
    title: "Usta ekibi (çırak / kalfa)",
    body: [
      "Usta, ekibine eklediği kişiyi davet bağlantısıyla ekler; kişi kendi FUWU hesabıyla katılır. Bir iş ekip üyesine atanırsa müşteriye yalnızca o kişinin adı gösterilir ve işe başlarken o kişinin kendi cihazındaki Face ID / parmak izi onayı istenir; biyometrik veri cihazdan çıkmaz.",
      "Ekip üyesi yalnızca kendisine atanan işin saha bilgilerini (randevu, adres, konum durumu, mesajlar) görür; müşterinin kimlik bilgilerini, ücret ve hak ediş bilgilerini göremez. Ekipten çıkan kişinin erişimi ve cihaz kaydı hemen kapanır.",
    ],
  },
  {
    title: "İş fotoğrafları (işin öncesi ve sonrası)",
    body: [
      "Usta, yaptığı işi belgelemek için işe başlarken en fazla iki, işi bitirirken en fazla iki fotoğraf çekebilir ve ne yaptığını tek cümleyle yazar. Bu fotoğraflar evinizin içinden olduğu için kişisel veri sayılır; yalnızca siz sipariş sayfasında açıkça izin verirseniz çekilir. İzin vermezseniz hizmet aynen sunulur, usta fotoğraf çekemez.",
      "Amaç, yapılan işin öncesini ve sonrasını kayıt altına alarak bir anlaşmazlıkta hem sizi hem ustayı korumaktır. Fotoğraflar reklamda, usta profilinde ya da başka bir amaçla kullanılmaz. Yalnızca siz, bu işin ustası (ya da işe atanmış ekip üyesi) ve bir uyuşmazlık incelemesinde FUWU destek ekibi görür.",
      "Fotoğraflar FUWU sunucusunda yeniden işlenir: çekim yeri, cihaz ve saat gibi gömülü bilgiler (EXIF) silinir, boyut küçültülür ve herkese kapalı bir alanda saklanır. İş tamamlandıktan en geç 30 gün sonra kendiliğinden silinir. İzninizi istediğiniz an geri alabilirsiniz; o anda çekilen tüm fotoğraflar silinir.",
    ],
  },
  {
    title: "Fuwi yapay zekâ asistanı",
    body: [
      "Fuwi'ye yazdığınız mesaj ve isteğe bağlı olarak eklediğiniz fotoğraf, sorunu anlamak ve uygun hizmeti önermek için FUWU sunucusu üzerinden yapay zekâ hizmet sağlayıcılarımıza (OpenAI ya da Anthropic) iletilir. Bu aktarım hizmetin sunulması için gereklidir; sağlayıcı verileri FUWU adına işler.",
      "Sipariş mesajlarında \"Çevir\" dediğinizde yalnızca o mesaj aynı sağlayıcıya iletilerek çevrilir; çeviri sipariş kaydıyla birlikte saklanır. Ustaya hazırlanan iş özeti için sipariş notunuz da aynı şekilde işlenir; iletişim bilgileri nottan ayıklanır.",
      "Giriş yaptıysanız Fuwi sohbetleriniz hesabınızda saklanabilir ve hesabınızı sildiğinizde silinir. Fuwi bir öneri aracıdır; acil durumlarda 112'yi arayın.",
    ],
  },
  {
    title: "Sipariş içi mesajlaşma, arama ve karşılıklı puanlama",
    body: [
      "Müşteri ile usta, sipariş onaylandığından iş bitiminden 24 saat sonrasına kadar uygulama içinden yazışabilir. Mesajlar hizmetin ifası, uyuşmazlıkların çözümü ve dolandırıcılığın önlenmesi amacıyla saklanır; mesajlardaki telefon numarası, e-posta ve IBAN otomatik olarak gizlenir.",
      "Taraflar birbirini FUWU santral numarası üzerinden arayabilir. Arama, telefon altyapı sağlayıcımız (Netgsm) aracılığıyla kurulur; iki taraf da birbirinin gerçek numarasını görmez. FUWU görüşme içeriğini kaydetmez; yalnızca arama talebinin zamanı ve durumu tutulur.",
      "İş tamamlandıktan sonra müşteri ustayı, usta da müşteriyi 1-5 yıldızla puanlayabilir. Ustalar müşterinin yalnızca toplam ortalamasını görür; tek tek puanlar ve notlar yalnızca FUWU tarafından görülür.",
    ],
  },
  {
    title: "Sesli komut",
    body: [
      "Arama kutusunda ve Fuwi asistanında mikrofona dokunarak konuşabilirsiniz. Cihazınızın veya tarayıcınızın kendi konuşma tanıması varsa ses cihazınızda yazıya çevrilir ve FUWU'ya yalnızca ortaya çıkan metin ulaşır.",
      "Konuşma tanıması olmayan cihaz ve tarayıcılarda en fazla 15 saniyelik kısa ses kaydı, yalnızca yazıya çevrilmesi için FUWU sunucusu üzerinden yapay zekâ hizmet sağlayıcımıza (OpenAI) iletilir. FUWU ses kaydını ve çevrilen metni saklamaz; metin yalnızca arama veya Fuwi'ye soru olarak kullanılır. Mikrofon izni yalnızca siz mikrofona dokunduğunuzda istenir.",
    ],
  },
  {
    title: "Usta cihaz doğrulaması (Face ID / parmak izi)",
    body: [
      "Hizmete başlamadan önce usta, usta profiline kayıtlı bir cihazda Face ID, parmak izi veya cihaz ekran kilidiyle onay verir. Bu doğrulama cihazın kendi güvenlik özelliğiyle (WebAuthn / passkey standardı) yapılır; yüz görüntüsü, yüz haritası veya parmak izi FUWU'ya gönderilmez ve FUWU tarafından işlenmez.",
      "FUWU yalnızca cihazın açık güvenlik anahtarını, ustanın verdiği cihaz adını, kayıt ve son kullanım zamanını ve hangi siparişte onay verildiğini saklar. Usta, cihazlarını usta panelinden istediği zaman kaldırabilir.",
    ],
  },
  {
    title: "İşleme amaçları",
    body: [
      "Veriler; hizmet talebini anlamak, kullanıcıyı uygun profillerle buluşturmak, usta başvurularını değerlendirmek, güvenli iletişim akışı sağlamak ve kötüye kullanımı önlemek amacıyla işlenir.",
      "İletişim bilgileri, kullanıcının talebine yanıt vermek veya başvuru süreci hakkında bilgilendirme yapmak için kullanılabilir.",
    ],
  },
  {
    title: "Haklarınız",
    body: [
      "KVKK kapsamındaki haklarınızla ilgili bilgi almak, verilerinize erişim talep etmek veya düzeltme/silme taleplerinizi iletmek için fuwuhizmet@gmail.com adresinden FUWU ekibine ulaşabilirsiniz.",
      "Talepler, kimlik doğrulama ve yasal saklama yükümlülükleri dikkate alınarak değerlendirilir.",
      "Hesabınızı uygulamada Hesabım bölümünden, web sitesinde Hesabım → Ayarlar → Gizlilik ve verilerin bölümünden anında silebilirsiniz. Silme ile profil, adres, favori ve Fuwi sohbet verileriniz silinir; Türk Ticaret Kanunu ve Vergi Usul Kanunu gereği saklanması zorunlu sipariş, ödeme ve fatura kayıtları yalnızca yasal süre boyunca tutulur. Ayrıntılar: fuwu.com.tr/hesap-silme",
    ],
  },
];

export default function KvkkPage() {
  return (
    <PolicyPage
      description="Kişisel verilerin işlenmesine dair temel bilgilendirme."
      descriptionKey="policy.kvkk.description"
      sections={sections}
      title="KVKK Aydınlatma Metni"
      titleKey="policy.kvkk.title"
      updatedAt="6 Aralık 2026"
    />
  );
}
