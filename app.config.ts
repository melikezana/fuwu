import type { ConfigContext, ExpoConfig } from "expo/config";

// app.json'daki ayarlara derleme anında eklenenler:
// - Android'de canlı harita (react-native-maps) Google Haritalar anahtarı ister. Anahtar EAS ortam değişkeni
//   GOOGLE_MAPS_ANDROID_API_KEY olarak tanımlıysa eklenir; yoksa uygulama haritasız sade konum şemasını gösterir.
// - Mağaza derlemesi Supabase anahtarı olmadan "demo modunda" açılırdı: EAS sunucusundaki production derlemesi
//   EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY yoksa durdurulur (yerelde ve Expo Go'da engel yok).
export default ({ config }: ConfigContext): ExpoConfig => {
  const mapsKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY?.trim();
  if (process.env.EAS_BUILD === "true" && process.env.EAS_BUILD_PROFILE === "production" && !process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()) {
    throw new Error("EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY eksik: `eas env:set` ile production ortamına ekleyin (README > Mağazaya çıkış).");
  }
  return {
    ...config,
    name: config.name ?? "FUWU",
    slug: config.slug ?? "fuwu",
    android: {
      ...config.android,
      ...(mapsKey ? { config: { ...config.android?.config, googleMaps: { apiKey: mapsKey } } } : {}),
    },
    extra: { ...config.extra, androidMaps: Boolean(mapsKey) },
  };
};
