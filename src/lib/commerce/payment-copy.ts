import { cardCheckoutEnabled, directPurchaseEnabled } from "@/lib/prelaunch";

/**
 * Ödeme anlatımı gerçek duruma göre: kart (iyzico) açıkken para FUWU güvencesinde bekler; şirket kurulana kadar ise
 * yalnızca iş bittikten sonra ustaya nakit ya da IBAN ile ödeme vardır. Kart açılınca metinler kendiliğinden döner.
 */
export function onlineCardLive(): boolean {
  return directPurchaseEnabled() && cardCheckoutEnabled();
}

export function paymentCopy(card = onlineCardLive()) {
  return card
    ? {
        how: "Satın alırken kartınla online ödersin; kart bilgilerin lisanslı ödeme kuruluşu iyzico’nun güvenli ekranına girilir. Paran iş bitip sen onaylayana kadar ustaya geçmez; sorun olursa iade edilir.",
        noShow: "Sipariş ekranındaki “Sorun Bildir” alanından kayıt oluşturursun. İş tamamlanmadıysa tamamlanma onayı vermezsin; ödemen ustaya geçmez ve iade süreci sipariş ekranında izlenir.",
        journeyTitle: "Onaylarsın, ödeme ustaya geçer",
        journey: "Sabit tutarı satın alırken online ödersin; paran iş bitip sen onaylayana kadar ustaya geçmez. Onayın olmadan ek ücret yok.",
        firstOrder: "Online güvenle öde; paran iş bitene kadar ustaya geçmez",
        securityTitle: "3D Secure ödeme",
        security: "Kartın, bankanın gönderdiği şifreyle doğrulanır. Ödemesi onaylanmayan randevu kesinleşmez.",
      }
    : {
        how: "Önce hizmet, sonra ödeme: iş bitince sabit tutarı ustana nakit verirsin ya da IBAN’ına gönderirsin. Ustanın IBAN’ı iş başlayınca sipariş sayfanda görünür. İş bitmeden ödeme yapma.",
        noShow: "Sipariş ekranındaki “Sorun Bildir” alanından kayıt oluşturursun ve ücretsiz iptal edersin. Ödeme iş bittikten sonra yapıldığı için usta gelmezse para ödemezsin.",
        journeyTitle: "İş biter, ödersin",
        journey: "İş bitince sabit tutarı ustana nakit ya da IBAN ile ödersin ve onaylarsın. İş bitmeden ödeme yapmazsın; onayın olmadan ek ücret yok.",
        firstOrder: "İş bitince ustana nakit ya da IBAN ile öde; iş bitmeden ödeme yok",
        securityTitle: "Önce hizmet, sonra ödeme",
        security: "Şimdilik ödeme iş bittikten sonra ustaya nakit ya da IBAN ile yapılır. Kartla online ödeme yakında.",
      };
}
