import type { AssistantAnalysis, AssistantCategory } from "@/lib/ai/assistant-schema";

/**
 * Fuwi'nin ev arızası bilgisi: Türkiye'deki evlerde en sık karşılaşılan sorunlar için güvenli ilk adımlar.
 * İki yerde kullanılır: (1) yapay zekâya talimat olarak (modelin dayanağı), (2) yapay zekâya ulaşılamadığında
 * doğrudan cevap olarak. Adımlar yalnızca kullanıcının güvenle yapabileceği, geri alınabilir işlerdir; gaz, pano
 * içi ve cihaz içi müdahale önerilmez. Acil durum (gaz kokusu, duman, su baskını) her zaman önce ayrıca yakalanır.
 */
export type HomePlaybook = {
  id: string;
  category: Exclude<AssistantCategory, "unknown">;
  urgency: "low" | "medium" | "high";
  issue: string;
  summary: string;
  steps: string[];
  avoid: string[];
  questions: string[];
  /** Sadeleştirilmiş (küçük harf, Türkçe işaretsiz) metinde aranır; hepsi değil biri eşleşmesi yeter. */
  patterns: RegExp[];
};

export const foldText = (value: string) =>
  value.toLocaleLowerCase("tr-TR").replaceAll("ı", "i").normalize("NFD").replace(/\p{M}/gu, "");

// Sıra önemlidir: daha özel durum önce gelir (ör. tavandan su gelmesi küften, sigorta atması elektrik kesintisinden önce).
export const homePlaybooks: HomePlaybook[] = [
  {
    id: "frozen-pipe",
    category: "plumbing",
    urgency: "high",
    issue: "Donmuş boru ya da su sayacı",
    summary: "Soğukta boru ya da su sayacı donmuş olabilir. Donan boru çözülürken çatlayıp su kaçırabilir; bu yüzden yavaş ısıtmak ve ana vanayı hazırda tutmak gerekir.",
    steps: [
      "Donan hattın musluğunu açık bırak; buz çözülünce su akabilsin.",
      "O bölgeyi ılık havayla, belli bir mesafeden ve yavaşça ısıt (oda ısıtıcısı ya da kuru ortamda saç kurutma makinesi).",
      "Ana su vanasının yerini öğren; boru çatlarsa hemen kapatabilmen için.",
      "Su gelince boru boyunca ıslaklık ya da damlama var mı kontrol et.",
    ],
    avoid: ["Boruya açık alev (çakmak, pürmüz) tutma.", "Boruya kaynar su dökme; ani ısıdan çatlayabilir.", "Islak zeminde elektrikli ısıtıcı kullanma."],
    questions: ["Hangi musluklardan su gelmiyor?", "Boru ya da sayaç açıkta mı (balkon, bahçe)?"],
    patterns: [/(boru|\bsu\b|musluk|sayac|tesisat)\w*.{0,25}(dondu|donmus|buz tut)/, /(donmus|buz tut)\w*.{0,20}(boru|\bsu\b|musluk|sayac)/],
  },
  {
    id: "ceiling-leak",
    category: "plumbing",
    urgency: "high",
    issue: "Tavandan ya da duvardan su gelmesi",
    summary: "Tavandan su geliyorsa kaynak çoğunlukla üst kattaki tesisat ya da çatıdır. Önce suyu elektrikten uzak tutmak, sonra kaynağı bulmak gerekir.",
    steps: [
      "Damlayan yerin altına kova koy, eşyaları uzaklaştır.",
      "Su bir lambaya ya da prize yakınsa o odanın sigortasını indir.",
      "Üst kat komşuna ya da yönetime haber ver; kaynak onların tesisatında olabilir.",
      "Islak alanın fotoğrafını çek; usta ve konut sigortası için gerekir.",
    ],
    avoid: ["Islak tavandaki lambayı açıp kapatma.", "Şişmiş alçıyı alttan bastırma; çökebilir."],
    questions: ["Su ne zamandan beri geliyor, artıyor mu?", "Üst katta banyo ya da mutfak mı var?"],
    patterns: [/(tavan|duvar)\w*.{0,30}(su (geliyor|damli|akiyor|sizdir|sizinti)|damliyor|akiyor|islak|islandi)/, /ust kat\w*.{0,30}(su|akit|sizdir|damla)/],
  },
  {
    id: "combi-pressure",
    category: "white_goods",
    urgency: "medium",
    issue: "Kombi su basıncı düşük",
    summary: "Kombinin su basıncı düşmüş olabilir. Çoğu kombi 1–2 bar arasında çalışır; basınç 1 barın altına inince kendini korumak için kapanır.",
    steps: [
      "Kombinin ekranındaki ya da göstergesindeki basınç değerine bak.",
      "Basınç 1 barın altındaysa kullanım kılavuzundaki “su doldurma” adımlarını uygula: doldurma musluğunu yavaşça aç, 1,5 bara gelince kapat.",
      "Kombiyi kapatıp açarak bir kez yeniden başlat.",
      "Basınç sık sık düşüyorsa tesisatta kaçak olabilir; petek ve boru diplerinde ıslaklık var mı bak.",
    ],
    avoid: ["Basıncı 2,5 barın üstüne çıkarma.", "Kombinin kapağını açma; gaz ve yanma bölümüne dokunma."],
    questions: ["Basınç kaç bar görünüyor?", "Ekranda bir hata kodu var mı?", "Kombinin markası ne?"],
    patterns: [/kombi\w*.{0,40}(basinc|\bbar\b|su eksil|su az|manometre|gosterge)/, /(basinc|\bbar\b).{0,30}kombi/],
  },
  {
    id: "combi-fault",
    category: "white_goods",
    urgency: "medium",
    issue: "Kombi çalışmıyor ya da arıza kodu veriyor",
    summary: "Kombi bir arıza koduna geçmiş ya da kendini kilitlemiş olabilir. Hata kodu ve marka, ustanın doğru parçayla gelmesini sağlar.",
    steps: [
      "Ekrandaki hata kodunu ve kombinin markasını not et ya da fotoğrafını çek.",
      "Doğal gaz vanasının açık olduğunu ve ocağın yandığını kontrol et (gaz geliyor mu).",
      "Kombinin fişinin takılı olduğunu kontrol et, ekrandaki reset düğmesine bir kez bas.",
      "Basınç 1 barın altındaysa önce kılavuza göre basıncı tamamla.",
    ],
    avoid: ["Reset'e art arda basma; bir kez dene, düzelmezse ustaya bırak.", "Kombinin kapağını açma, gaz bağlantısına dokunma."],
    questions: ["Ekranda hangi hata kodu yazıyor?", "Kombinin markası ve yaşı ne?", "Sıcak su da mı gelmiyor, yalnızca kalorifer mi?"],
    patterns: [/kombi\w*.{0,40}(calismiyor|yanmiyor|isitmiyor|sicak su (yok|gelmiyor|vermiyor)|ariza|hata|kod|kilitlen|ates almiyor|\b[efa] ?\d{1,3}\b|ses|gurultu|bakim)/, /kombi(m|miz)?\b/],
  },
  {
    id: "water-heater",
    category: "white_goods",
    urgency: "medium",
    issue: "Şofben ya da termosifonda sıcak su yok",
    summary: "Şofben ya da termosifonda sıcak su yoksa önce enerji/gaz beslemesi, sonra cihazın kendisi kontrol edilmeli.",
    steps: [
      "Termosifonsa fişinin takılı ve sigortasının açık olduğunu kontrol et.",
      "Gazlı şofbense evde ocağın yandığını (gaz geldiğini) kontrol et.",
      "Cihazdan su damlıyorsa altındaki ara musluğu kapat.",
    ],
    avoid: ["Şofbenin kapağını açma; gaz bağlantısına dokunma.", "Şofben açıkken baş ağrısı ya da mide bulantısı olursa cihazı kapat, pencereleri aç ve 112'yi ara."],
    questions: ["Şofben gazlı mı, elektrikli termosifon mu?", "Cihazdan su damlıyor mu?"],
    patterns: [/(sofben|termosifon|su isitici)\w*/],
  },
  {
    id: "radiator-cold",
    category: "plumbing",
    urgency: "medium",
    issue: "Petek ısınmıyor",
    summary: "Peteğin üstü soğuk, altı sıcaksa içinde hava birikmiştir; altı soğuk, üstü sıcaksa tortu birikmiş olabilir.",
    steps: [
      "Peteğin vanasının (termostatik başlık) açık olduğundan emin ol.",
      "Üstü soğuksa: kombi çalışırken peteğin üst köşesindeki hava alma vidasını bir bezle tutup çeyrek tur aç; su gelmeye başlayınca kapat.",
      "Hava aldıktan sonra kombinin basıncına bak; düştüyse 1,5 bara tamamla.",
      "Altı soğuksa ya da birçok petek ısınmıyorsa petek temizliği gerekebilir.",
    ],
    avoid: ["Hava alma vidasını tamamen sökme.", "Sıcak suya çıplak elle dokunma."],
    questions: ["Peteğin üstü mü altı mı soğuk?", "Kaç petek ısınmıyor?"],
    patterns: [/(petek|radyator|kalorifer)\w*.{0,40}(isinmiyor|isitmiyor|soguk|ilik|hava|yarisi|alti|ustu|yanmiyor|calismiyor|temizl)/],
  },
  {
    id: "breaker-trips",
    category: "electric",
    urgency: "medium",
    issue: "Sigorta ya da kaçak akım rölesi atıyor",
    summary: "Sigortanın atması bir hatta aşırı yük ya da kaçak olduğunu gösterir; sigorta seni korumak için devreyi keser.",
    steps: [
      "Son taktığın ya da çalıştırdığın cihazı fişten çek (ısıtıcı, çamaşır makinesi, su ısıtıcısı sık nedendir).",
      "Panoda inen sigortayı bir kez kaldır.",
      "Hemen yeniden atıyorsa kaldırmayı bırak ve hangi odaların elektriğinin gittiğini not et.",
      "Banyo, balkon gibi ıslak bir yerde priz ya da cihaz var mı kontrol et.",
    ],
    avoid: ["Sigortayı bantlayıp ya da elle tutarak açık tutmaya çalışma.", "Pano kapağını söküp içine müdahale etme.", "Islak elle panoya dokunma."],
    questions: ["Sigorta ne zaman atıyor (belli bir cihaz çalışınca mı)?", "Evin tamamı mı gidiyor, bir oda mı?"],
    patterns: [/(sigorta|kacak akim|salter|\brole)\w*.{0,30}(atiyor|atti|indi|iniyor|dusuyor|kaldirmiyor|kalkmiyor|tutmuyor)/],
  },
  {
    id: "power-outage",
    category: "electric",
    urgency: "low",
    issue: "Evde elektrik yok",
    summary: "Evin tamamında elektrik yoksa önce bölgesel bir kesinti olup olmadığına bakmak gerekir.",
    steps: [
      "Komşularda ve apartman merdiven ışığında elektrik var mı bak.",
      "Herkeste yoksa bölgesel kesintidir; 186 Elektrik Arıza hattından bilgi alabilirsin.",
      "Yalnızca sende yoksa paneldeki ana şalteri ve kaçak akım rölesini kontrol et; inmişse bir kez kaldır.",
      "Kaldırınca hemen atıyorsa bir cihaz ya da hat kaçak yapıyordur; elektrikçi baksın.",
    ],
    avoid: ["Sayaca ya da bina panosuna müdahale etme."],
    questions: ["Komşularda elektrik var mı?", "Paneldeki şalter inik mi?"],
    patterns: [/(elektrik(ler)?|cereyan|isiklar)\w*.{0,20}(gitti|kesildi|yok|tamamen|komple)/, /hic elektrik yok/],
  },
  {
    id: "socket",
    category: "electric",
    urgency: "medium",
    issue: "Priz çalışmıyor ya da zarar görmüş",
    summary: "Prizde akım yoksa bağlı olduğu sigorta inmiş ya da priz içindeki bağlantı gevşemiş olabilir. Kararma ya da erime varsa o priz kullanılmamalı.",
    steps: [
      "Aynı odadaki diğer prizleri ve panodaki sigortaları kontrol et.",
      "Prizde kararma, erime ya da ısınma varsa o prizi kullanmayı bırak ve sigortasını indir.",
      "Gevşek ya da yerinden çıkmış prize cihaz takma.",
    ],
    avoid: ["Priz kapağını sökme.", "Uzatma kablolarını birbirine ekleyerek tek prize yük bindirme."],
    questions: ["Prizde kararma ya da yanık izi var mı?", "Odadaki diğer prizler çalışıyor mu?"],
    patterns: [/priz\w*.{0,30}(calismiyor|akim yok|elektrik (gelmiyor|yok)|gevsek|sallan|cikti|kirildi|karar|erid|isin|degis|tak)/],
  },
  {
    id: "lighting",
    category: "electric",
    urgency: "low",
    issue: "Avize, lamba ya da aydınlatma işi",
    summary: "Avize ya da lamba takmak kısa bir elektrik işidir. Işığın titremesi çoğunlukla ampulden ya da gevşek bağlantıdan olur.",
    steps: [
      "Yanmıyorsa önce ampulü değiştirip dene.",
      "Takma ya da değişim yapılacaksa o hattın sigortasını indir.",
      "Yeni avizenin ağırlığını ve tavanın beton mu asma tavan mı olduğunu not et.",
    ],
    avoid: ["Sigorta açıkken kablo uçlarına dokunma."],
    questions: ["Kaç avize ya da lamba takılacak?", "Tavan beton mu, asma tavan mı?"],
    patterns: [/(avize|lamba|aplik|\bspot|\bled\b|armatur|aydinlatma)\w*.{0,30}(tak|montaj|degis|as(ma|il|tir)|yanmiyor|titri|yanip son|kirpis)/],
  },
  {
    id: "toilet-running",
    category: "plumbing",
    urgency: "medium",
    issue: "Rezervuar sürekli su akıtıyor ya da çalışmıyor",
    summary: "Rezervuar sürekli su akıtıyorsa içindeki şamandıra ya da conta ayarı bozulmuştur; ayda tonlarca su boşa gidebilir.",
    steps: [
      "Klozetin arkasındaki ara musluğu kapat; akış durur.",
      "Rezervuar kapağı açılabiliyorsa şamandıranın bir yere takılıp takılmadığına bak.",
      "Sızıntı klozetin dibindeyse yeri kurulayıp fotoğrafını çek.",
    ],
    avoid: ["Rezervuar iç mekanizmasını zorlayarak sökme."],
    questions: ["Rezervuar gömme mi, klozetin üstünde mi?", "Su klozetin içine mi akıyor, dışına mı?"],
    patterns: [/(rezervuar|sifon|klozet|tuvalet)\w*.{0,30}(surekli|durmadan|su akit|su kacir|dolmuyor|doldurmuyor|basmiyor|tutmuyor|bozuk|calismiyor|sizdir)/],
  },
  {
    id: "sink-leak",
    category: "plumbing",
    urgency: "medium",
    issue: "Lavabo ya da evye altında su kaçağı",
    summary: "Lavabo altından su geliyorsa çoğunlukla sifon bağlantısı gevşemiş, conta eskimiş ya da ara musluğun hortumu sızdırıyordur.",
    steps: [
      "Lavabo altındaki ara muslukları kapat ve dolabı boşalt.",
      "Damlayan yerin altına kap koy, ıslak yeri kurula.",
      "Suyu kısa süre açıp nereden damladığına bak: sifon, hortum ya da musluk bağlantısı.",
      "Sifonun elle sıkılan plastik somunu gevşekse elle hafifçe sıkabilirsin.",
    ],
    avoid: ["Plastik somunları penseyle aşırı sıkma; çatlayabilir.", "Islak dolabın içindeki prize ya da uzatma kablosuna dokunma."],
    questions: ["Su sifondan mı, hortumdan mı geliyor?", "Mutfak mı banyo mu?"],
    patterns: [/(lavabo|evye|sifon|tezgah)\w*.{0,20}\balt\w*.{0,25}(su|damla|sizdir|islak|kacak)/, /(lavabo|evye)\w*.{0,25}(sizdiriyor|su kaciriyor|damliyor)/],
  },
  {
    id: "drain-clog",
    category: "plumbing",
    urgency: "medium",
    issue: "Gider ya da klozet tıkanıklığı",
    summary: "Gider tıkanıklığı çoğunlukla sifonda biriken yağ, saç ya da sabun kalıntısından olur.",
    steps: [
      "Suyu kullanmayı bırak; taşma riski varsa ilgili musluğu kapat.",
      "Lavabo ya da duşta pompa (vantuz) ile birkaç kez bastır; taşma deliğini ıslak bezle kapatırsan daha etkili olur.",
      "Lavabo altındaki sifonun altına kova koyup elle açılan haznesini temizleyebilirsin.",
      "Klozet tıkalıysa sifonu tekrar tekrar çekme; su taşabilir.",
    ],
    avoid: ["Farklı lavabo açıcı kimyasalları karıştırma; zehirli gaz çıkabilir.", "Kimyasal döktükten sonra pompa kullanma; sıçrayabilir.", "Gidere tel ya da sert çubukla zorlama; boru zarar görebilir."],
    questions: ["Tıkanıklık lavaboda mı, duşta mı, klozette mi?", "Başka giderlerde de su yavaş mı gidiyor?"],
    patterns: [/(lavabo|gider|evye|kuvet|\bdus(ta|un|taki|tan)?\b|banyo|mutfak|tuvalet|klozet|pis su|kanalizasyon)\w*.{0,30}(tika|akmiyor|gitmiyor|yavas|su birik|tasti|tasiyor|koku)/, /tikan(di|ik|mis)|tikali/],
  },
  {
    id: "tap",
    category: "plumbing",
    urgency: "low",
    issue: "Musluk ya da batarya damlatıyor",
    summary: "Musluğun damlatması genellikle iç conta ya da kartuş aşınmasındandır; değişimi kısa bir iştir.",
    steps: [
      "Lavabo altındaki ara musluğu kapatarak damlamayı durdur.",
      "Bataryanın markasını ve fotoğrafını hazırla; usta doğru parçayla gelir.",
    ],
    avoid: ["Musluğu aşırı sıkarak kapatmaya çalışma; conta tamamen bozulabilir."],
    questions: ["Mutfak mı banyo bataryası mı?", "Değişim mi, tamir mi istiyorsun?"],
    patterns: [/(musluk|batarya|armatur|dus baslik|dus seti)\w*.{0,30}(damla|akiyor|sizdir|kacir|gevsek|kapanmiyor|bozuk|degis|tak)/],
  },
  {
    id: "ac",
    category: "white_goods",
    urgency: "low",
    issue: "Klima su damlatıyor, soğutmuyor ya da bakım istiyor",
    summary: "Klimanın su damlatması çoğunlukla tıkalı tahliye hortumundan ya da kirli filtreden olur; soğutmaması filtre ya da gaz kaynaklı olabilir.",
    steps: [
      "Klimayı kapat ve damlayan suyun altına havlu koy.",
      "Kılavuzdaki gibi ön kapağı açıp filtreleri çıkar, ılık suyla yıka, kuruyunca tak.",
      "Dış ünitenin önünde havayı kesen bir şey olup olmadığına bak.",
    ],
    avoid: ["Dış üniteye balkon dışından ulaşmaya çalışma.", "Gaz borularını sökme."],
    questions: ["Klima kaç BTU ve ne zamandır bakım yapılmadı?", "Su iç üniteden mi damlıyor?"],
    patterns: [/klima\w*/],
  },
  {
    id: "washer",
    category: "white_goods",
    urgency: "low",
    issue: "Çamaşır makinesi arızası",
    summary: "Çamaşır makinesi suyu boşaltmıyorsa çoğunlukla pompa filtresi tıkalıdır; kapak kilidi de su boşalınca açılır.",
    steps: [
      "Makineyi kapat ve fişini çek.",
      "Ön alt köşedeki pompa filtresi kapağının altına geniş bir kap ve havlu koy; filtreyi yavaşça açıp içindeki bozuk para, toka gibi şeyleri temizle.",
      "Tahliye hortumunun bükülmediğini kontrol et.",
      "Sıkmada sallanıyorsa makinenin ayakları dengesizdir; düz zemine alınmalı.",
    ],
    avoid: ["Su doluyken kapağı zorlayarak açma.", "Makinenin arka kapağını açma."],
    questions: ["Ekranda hata kodu var mı?", "Makinenin markası ne?"],
    patterns: [/camasir makine\w*/],
  },
  {
    id: "dishwasher",
    category: "white_goods",
    urgency: "low",
    issue: "Bulaşık makinesi arızası",
    summary: "Bulaşık makinesinin dibinde su kalıyorsa ya da iyi yıkamıyorsa alt filtre tıkalı olabilir.",
    steps: [
      "Makineyi kapat ve fişini çek.",
      "Alt sepetin altındaki filtreyi çevirerek çıkar, akan suyun altında yıka.",
      "Tahliye hortumunun bükülmediğini kontrol et.",
    ],
    avoid: ["Makinenin arka ya da alt panelini açma."],
    questions: ["Ekranda hata kodu var mı?", "Makinenin markası ne?"],
    patterns: [/bulasik makine\w*/],
  },
  {
    id: "fridge",
    category: "white_goods",
    urgency: "medium",
    issue: "Buzdolabı soğutmuyor",
    summary: "Buzdolabı soğutmuyorsa ayar düğmesi, kapak contası ve arkadaki hava boşluğu kontrol edilmeli; kompresör arızasında usta gerekir.",
    steps: [
      "Termostat ayarının yanlışlıkla en düşüğe alınmadığını kontrol et.",
      "Kapak contasının tam kapandığını kontrol et; araya bir kağıt koyup çekince zorlanmalı.",
      "Dolabın arkasında hava dolaşımı için boşluk bırak.",
      "Bozulabilecek yiyecekleri soğuk bir yere al.",
    ],
    avoid: ["Buzları bıçakla kazıma; gaz borusu delinebilir."],
    questions: ["Hiç mi soğutmuyor, az mı?", "Motor sesi geliyor mu?"],
    patterns: [/(buzdolab|derin dondurucu)\w*/],
  },
  {
    id: "lockout",
    category: "locksmith",
    urgency: "high",
    issue: "Kapıda kalma ya da kilit sorunu",
    summary: "Kapıda kaldıysan çilingir kapıyı zarar vermeden açabilir; adrese ait bir belge ya da kimlik istenebilir.",
    steps: [
      "Ocakta yemek, açık su ya da içeride biri varsa 112'yi ara.",
      "Kapıyı zorlama; kilit ve kasa zarar görebilir.",
      "Yedek anahtarı olan bir yakının ya da yöneticin var mı düşün.",
      "Kimliğin yanındaysa hazırla; adres doğrulaması istenebilir.",
    ],
    avoid: ["Tanımadığın, ilan panosundaki kişilere ödeme yapıp kapı açtırma."],
    questions: ["Kapı çelik kapı mı?", "Anahtar kilitte mi kaldı, kayıp mı?"],
    patterns: [/kapi(da|nin onunde)? kald/, /disarida kaldim/, /anahtar\w*.{0,25}(icerde|iceride|kayb|kirildi|kilitte|kaldi|unuttum)/, /kapi\w*.{0,20}(acilmiyor|kilitlendi|kilitli|kapandi)/, /(kilit|barel)\w*.{0,20}(degis|bozuk|takil|donmuyor|ac)/, /cilingir/],
  },
  {
    id: "mold",
    category: "painting",
    urgency: "low",
    issue: "Küf ve nem",
    summary: "Küf, sürekli nemin işaretidir. Boyamadan önce nemin kaynağı (yoğuşma, sızıntı ya da yalıtım) çözülmelidir; yoksa küf geri gelir.",
    steps: [
      "Odayı günde birkaç kez 10 dakika havalandır.",
      "Mobilyaları duvardan birkaç santim uzaklaştır.",
      "Küflü alanın fotoğrafını çek ve ne kadar büyüdüğünü not et.",
    ],
    avoid: ["Çamaşır suyunu başka temizlik kimyasalıyla karıştırma.", "Küfün üzerine doğrudan boya yaptırma."],
    questions: ["Küf hangi odada ve ne büyüklükte?", "Duvarda ıslaklık ya da su izi var mı?"],
    patterns: [/\b(kuf|rutubet|nem)\w*/],
  },
  {
    id: "tv-mount",
    category: "furniture",
    urgency: "low",
    issue: "TV ya da raf duvar montajı",
    summary: "Duvara montajda duvarın tipi ve askının taşıyacağı ağırlık önemlidir.",
    steps: [
      "TV'nin ekran boyutunu (inç) ve arkasındaki montaj delik ölçüsünü (VESA) not et.",
      "Duvarın beton mu alçıpan mı olduğunu öğren.",
      "Duvarın içinden kablo ya da boru geçebilir; delmeyi ustaya bırak.",
    ],
    avoid: ["Alçıpan duvara uygun dübel olmadan ağır askı takma."],
    questions: ["TV kaç inç?", "Askı aparatın var mı?"],
    patterns: [/(televizyon|\btv\b|\braf(i|lar)?\b|\bayna|\btablo)\w*.{0,30}(duvara|as(ma|il|tir)|montaj)/],
  },
  {
    id: "furniture-assembly",
    category: "furniture",
    urgency: "low",
    issue: "Mobilya montajı",
    summary: "Mobilya montajında süreyi parça sayısı ve dolabın duvara sabitlenip sabitlenmeyeceği belirler.",
    steps: [
      "Ürünün marka/model bilgisini ve kutu fotoğrafını hazırla.",
      "Parçaların ve vida poşetinin eksiksiz olduğunu kontrol et.",
      "Uzun dolaplar devrilmesin diye duvara sabitlenmelidir; duvarın tipini öğren.",
    ],
    avoid: [],
    questions: ["Kaç parça mobilya kurulacak?", "Gardırop gibi uzun bir dolap var mı?"],
    patterns: [/(mobilya|gardirop|dolap|yatak|masa|kitaplik|ikea)\w*.{0,30}(kur|montaj|takil|birlestir)/],
  },
  {
    id: "deep-clean",
    category: "cleaning",
    urgency: "low",
    issue: "Ev temizliği",
    summary: "Temizlikte süreyi ve fiyatı evin büyüklüğü ve oda sayısı belirler; taşınma ve inşaat sonrası temizlik daha kapsamlıdır.",
    steps: [
      "Evin oda sayısını (ör. 2+1) ve yaklaşık m²'sini hazırla.",
      "Cam, fırın içi, balkon gibi ek işleri belirle; ekstra olarak seçilebilir.",
      "Evcil hayvan ya da hassas yüzey (mermer, ahşap) varsa belirt.",
    ],
    avoid: [],
    questions: ["Ev kaç oda?", "Taşınma ya da inşaat sonrası mı?"],
    patterns: [/(ev|daire|ofis|villa)\w*.{0,20}temiz/, /temizlik/, /(tasinma|insaat|tadilat) (oncesi|sonrasi)/, /(hali|koltuk|yatak)\w*.{0,15}(yika|temiz)/],
  },
  {
    id: "painting",
    category: "painting",
    urgency: "low",
    issue: "Boya badana",
    summary: "Boya badanada fiyatı oda sayısı, tavanların boyanıp boyanmayacağı ve duvarın durumu belirler.",
    steps: [
      "Boyanacak oda sayısını ve tavanların dahil olup olmadığını belirle.",
      "Çatlak, kabarma ya da nem izi varsa fotoğrafla; boyadan önce onarılmalı.",
      "Eşyaların odada kalıp kalmayacağını düşün; koruma örtüsü gerekir.",
    ],
    avoid: [],
    questions: ["Kaç oda boyanacak?", "Tavanlar da boyanacak mı?"],
    patterns: [/(boya|badana)\w*/],
  },
  {
    id: "moving",
    category: "moving",
    urgency: "low",
    issue: "Eşya taşıma ya da evden eve nakliye",
    summary: "Taşımada süreyi ve fiyatı eşya miktarı, kat sayısı ve asansör durumu belirler.",
    steps: [
      "İki adresin kat bilgisini ve asansör durumunu not et.",
      "Büyük eşyaların listesini çıkar (dolap, koltuk, beyaz eşya).",
      "Kırılacak eşyaları ayrıca belirt.",
    ],
    avoid: [],
    questions: ["Kaç parça büyük eşya var?", "İki adreste de asansör var mı?"],
    patterns: [/(evden eve|nakliye|tasinma|tasinacak|tasinacag|tasit|esya tasi|tasimam lazim)/],
  },
];

/**
 * Mesaja uyan bilgi. category verilirse (anahtar kelimeyle bulunan kategori) yalnızca o kategorideki bilgi seçilir:
 * "koli ve buzdolabı taşınacak" buzdolabı arızasına değil taşımaya gider.
 */
export function matchPlaybook(text: string, category: AssistantCategory = "unknown"): HomePlaybook | null {
  const folded = foldText(text);
  const matches = homePlaybooks.filter(playbook => playbook.patterns.some(pattern => pattern.test(folded)));
  return (category === "unknown" ? matches[0] : matches.find(playbook => playbook.category === category)) ?? null;
}

/** Yapay zekâ yokken eşleşen bilgiye göre ilk değerlendirme (Türkçe). Acil durum ayrıca ezilir. */
export function playbookAnalysis(playbook: HomePlaybook): AssistantAnalysis {
  return {
    summary: `${playbook.summary} Aşağıdaki adımlarla güvenle başlayabilirsin; kesin değerlendirmeyi usta yerinde yapar.`,
    likelyIssue: playbook.issue,
    category: playbook.category,
    urgency: playbook.urgency,
    confidence: 0.6,
    safeFirstSteps: playbook.steps.slice(0, 5),
    avoidDoing: playbook.avoid.slice(0, 5),
    professionalNeeded: true,
    emergencyMessage: null,
    followUpQuestions: playbook.questions.slice(0, 3),
    providerSearchRecommended: true,
  };
}

/**
 * Modele verilen kısa uzman notları (sistem talimatında, sabit → önbelleklenir). Yalnızca başlık ve özet: adımlar ve
 * kaçınılacaklar artık mesaja özel olarak bilgi tabanından (src/lib/ai/knowledge) kullanıcı turunda verilir; böylece
 * her istekte ~12 bin karakter yerine ~4 bin karakter sabit metin gider.
 */
export function playbookPrompt(category?: string) {
  const list = category ? homePlaybooks.filter(playbook => playbook.category === category) : homePlaybooks;
  return list.map(playbook => `- ${playbook.issue} [${playbook.category}]: ${playbook.summary}`).join("\n");
}
