// Claude Code PostToolUse kancası: düzenlenen src/e2e/tests/scripts dosyasını ESLint'ten geçirir.
// Yalnızca hızlı, dosya başına kontrol; tam kapılar `fuwu-test-all` ile çalışır. Güvenlik onaylarını etkilemez.
import { spawnSync } from "node:child_process";
let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", chunk => { input += chunk; });
process.stdin.on("end", () => {
  let file = "";
  try { file = JSON.parse(input)?.tool_input?.file_path ?? ""; } catch { /* kanca girdisi okunamadı */ }
  if (!/\.(ts|tsx|mjs|js)$/.test(file) || !/(^|\/)(src|e2e|tests|scripts)\//.test(file.replace(process.cwd() + "/", ""))) return;
  const result = spawnSync("node", ["node_modules/eslint/bin/eslint.js", "--max-warnings=0", file], { encoding: "utf8", timeout: 100_000 });
  if (result.status !== 0) { process.stdout.write(`[fuwu-hook] ESLint: ${file}\n${(result.stdout || result.stderr || "").slice(0, 4000)}`); process.exitCode = 2; }
});
