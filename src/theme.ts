// FUWU renkleri sitedeki kimlikle aynı: turuncu vurgu, lacivert yazı, krem zemin.
export const colors = {
  orange: "#FF6500", // logo, çizgiler, ilerleme
  cta: "#F25E00", // beyaz yazılı düğmeler (okunurluk için bir ton koyu)
  orangeIcon: "#E05500", // açık zeminde turuncu ikon
  orangeText: "#B84A00", // açık zeminde turuncu yazı
  peach: "#FFF1E6",
  navy: "#182033",
  navy2: "#2A3449",
  navyLine: "#36405A",
  green: "#17745F",
  greenDark: "#0F5444",
  mint: "#E8F3EF",
  bg: "#FAF8F5",
  card: "#FFFFFF",
  line: "#ECE6DE",
  lineSoft: "#F0EBE4",
  muted: "#5B6170",
  onNavyMuted: "#C9CED8",
  danger: "#B42318",
  dangerBg: "#FDECEA",
} as const;

export const fonts = {
  400: "Inter_400Regular",
  500: "Inter_500Medium",
  600: "Inter_600SemiBold",
  700: "Inter_700Bold",
  800: "Inter_800ExtraBold",
} as const;

export type Weight = keyof typeof fonts;

// Renk değil: yüzey derinliği. Kartlar düz çizgi yerine yumuşak gölgeyle ayrışır (premium görünüm).
export const shadow = {
  card: "0px 1px 2px rgba(24, 32, 51, 0.04), 0px 6px 20px rgba(24, 32, 51, 0.06)",
  raised: "0px 2px 6px rgba(24, 32, 51, 0.06), 0px 18px 40px rgba(24, 32, 51, 0.14)",
} as const;

/** Fotoğrafın altını koyulaştıran geçiş: üstte şeffaf, altta lacivert (colors.navy). */
export const photoShade = "linear-gradient(180deg, rgba(24, 32, 51, 0) 0%, rgba(24, 32, 51, 0.35) 45%, rgba(24, 32, 51, 0.94) 100%)";
