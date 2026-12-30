import { useRouter } from "expo-router";
import { View } from "react-native";
import { Button, Sparkle, Txt } from "@/components/ui";
import type { SecretaryAgenda, SecretaryTarget } from "@/lib/secretary";
import { colors } from "@/theme";

/** Müşterinin sekreter kartı: Fuwi'nin öncelik sırasıyla en fazla dört notu. Her notta tek düğme vardır. */
export function SecretaryCard({ agenda }: { agenda: SecretaryAgenda }) {
  const router = useRouter();
  const go = (target: SecretaryTarget) => {
    if (target.screen === "order" && target.id) router.push({ pathname: "/siparis/[id]", params: { id: target.id } });
    else if (target.screen === "chat" && target.id) router.push({ pathname: "/mesaj/[id]", params: { id: target.id } });
  };
  const count = agenda.notes.length;
  if (!count) return null;
  return (
    <View accessibilityRole="summary" style={{ backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.line, padding: 16, gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Sparkle size={18} color={colors.orangeIcon} />
        <Txt size={12} w={700} color={colors.orangeText} style={{ letterSpacing: 1 }}>SEKRETERİN FUWİ</Txt>
      </View>
      <Txt size={18} w={800}>{agenda.greeting} Sana {count} notum var.</Txt>
      {agenda.notes.map((note, index) => (
        <View key={note.kind} style={{ gap: 10, paddingTop: 12, borderTopWidth: index === 0 ? 0 : 1, borderTopColor: colors.lineSoft }}>
          {note.urgent ? (
            <View style={{ alignSelf: "flex-start", paddingHorizontal: 10, height: 24, borderRadius: 12, backgroundColor: colors.peach, justifyContent: "center" }}>
              <Txt size={12} w={700} color={colors.orangeText}>Önce bu</Txt>
            </View>
          ) : null}
          <Txt size={15} w={500}>{note.text}</Txt>
          {note.target.screen === "orders" ? null : <Button label={note.cta} size="md" variant={note.urgent ? "primary" : "secondary"} iconRight="arrow-right" onPress={() => go(note.target)} style={{ alignSelf: "flex-start" }} />}
        </View>
      ))}
      {agenda.hidden > 0 ? <Txt size={13} color={colors.muted}>{agenda.hidden} not daha var; bunlar bitince sıradakini gösteririm.</Txt> : null}
    </View>
  );
}
