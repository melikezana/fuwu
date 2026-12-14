import { defineConfig, devices } from "@playwright/test";

// Kalıcı kalite kapısı: veritabanına bağlanmayan production build üzerinde (Supabase anahtarı yok)
// herkese açık sayfaların yerleşimi, kırık bağlantı/görseli, konsol/hydration hatası, erişilebilirliği
// ve görsel regresyonu. Oturum gerektiren rol ekranları izole Supabase ile e2e/ altında test edilir.
const port = process.env.QUALITY_PORT || "3140";
const baseURL = `http://127.0.0.1:${port}`;
// Yerelde kurulu Chromium farklı bir yoldaysa (ör. ağ izni olmayan ortam) buradan verilir; CI'da boş kalır.
const chromiumPath = process.env.PW_CHROMIUM_EXECUTABLE || undefined;

export default defineConfig({
  testDir: "./tests/quality",
  timeout: 240_000,
  expect: {
    timeout: 10_000,
    // Görsel regresyon: küçük kenar yumuşatma farklarına tolerans; yerleşim kayması yakalanır.
    toHaveScreenshot: { maxDiffPixelRatio: 0.01, threshold: 0.2, animations: "disabled", caret: "hide", scale: "css" },
  },
  // Eksik ya da farklı görsel temel asla kendiliğinden kabul edilmez; güncelleme yalnızca elle,
  // gözden geçirilerek yapılır (bkz. tests/quality/README.md).
  updateSnapshots: "none",
  snapshotPathTemplate: "tests/quality/__screenshots__/{projectName}/{arg}{ext}",
  fullyParallel: true,
  workers: process.env.CI ? 2 : 2,
  retries: 0,
  reporter: [[process.env.CI ? "github" : "list"], ["html", { open: "never", outputFolder: "artifacts/qa/report" }], ["json", { outputFile: "artifacts/qa/quality.json" }]],
  outputDir: "artifacts/qa/results",
  use: { baseURL, trace: "off", screenshot: "only-on-failure", video: "off", locale: "tr-TR", timezoneId: "Europe/Istanbul", serviceWorkers: "block" },
  webServer: {
    command: `npx next start --hostname 127.0.0.1 --port ${port}`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
    // Yalnızca herkese açık, anahtarsız ortam: production verisine ulaşamaz.
    env: { NEXT_PUBLIC_SUPABASE_URL: "", NEXT_PUBLIC_SUPABASE_ANON_KEY: "", SUPABASE_SERVICE_ROLE_KEY: "", NEXT_PUBLIC_SITE_URL: baseURL },
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], launchOptions: { executablePath: chromiumPath } } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
});
