import { useRouter } from "expo-router";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { IconButton, Message, Row, Txt } from "@/components/ui";
import { distanceContractSections, preInformationSections } from "@/lib/legal/distance-contract";
import { useBooking } from "@/store/booking";
import { colors } from "@/theme";

// Ön Bilgilendirme Formu ve Mesafeli Hizmet Sözleşmesi web ile aynı kaynaktan üretilir (sürüm sunucuda doğrulanır).
export default function LegalDocs() {
  const router = useRouter();
  const docs = useBooking((s) => s.docs);
  const close = () => router.back();
  if (!docs) return <SafeAreaView style={{ flex: 1 }}><Message title="Belge hazır değil" text="Ödeme adımına dönüp tekrar dene." action="Kapat" onAction={close} /></SafeAreaView>;

  const parts = [
    { title: "Ön Bilgilendirme Formu", sections: preInformationSections(docs) },
    { title: "Mesafeli Hizmet Sözleşmesi", sections: distanceContractSections(docs) },
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top", "bottom"]}>
      <Row style={{ paddingHorizontal: 20, paddingVertical: 12, justifyContent: "space-between" }}>
        <Txt size={18} w={800}>Sözleşme belgeleri</Txt>
        <IconButton name="x" label="Kapat" onPress={close} />
      </Row>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32, gap: 18 }}>
        {parts.map((part) => (
          <View key={part.title} style={{ gap: 12 }}>
            <Txt size={20} w={800}>{part.title}</Txt>
            {part.sections.map((s) => (
              <View key={s.title} style={{ gap: 6 }}>
                <Txt w={700}>{s.title}</Txt>
                {s.body.map((line, i) => <Txt key={i} size={14} color="#2B3245">{line}</Txt>)}
              </View>
            ))}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
