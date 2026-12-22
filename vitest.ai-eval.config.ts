import path from "node:path";
import { defineConfig } from "vitest/config";

// Fuwi değerlendirme koşusu: veri setini kural katmanından geçirir, ölçer, rapor yazar. `npm run ai:eval`.
export default defineConfig({
  resolve: { alias: { "@": path.resolve("src") } },
  test: { name: "fuwi-eval", environment: "node", include: ["tests/ai-eval/**/*.test.ts"], setupFiles: ["./tests/setup.ts"], testTimeout: 120_000 },
});
