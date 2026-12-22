// Fuwi değerlendirme veri setini tohumdan üretir: deterministik çoğaltma + aile bazlı bölme.
// Kullanım: node scripts/ai/build-dataset.mjs  → datasets/fuwi/generated/{train,val,test}.v1.jsonl + manifest.json
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { DATASET_VERSION, families } from "../../datasets/fuwi/seed.v1.mjs";

const fold = s => s.toLocaleLowerCase("tr-TR").replaceAll("ı", "i").normalize("NFD").replace(/\p{M}/gu, "");
const h = s => parseInt(createHash("sha256").update(s).digest("hex").slice(0, 8), 16);

// Çoğaltmalar: gerçek kullanıcı yazımını taklit eder. Her biri etiketi DEĞİŞTİRMEZ.
const augmenters = {
  no_diacritics: t => fold(t),
  lowercase_nopunct: t => t.toLocaleLowerCase("tr-TR").replace(/[.,!?;:]/g, ""),
  slang_prefix: t => `${["abi ", "ya ", "hocam ", "kardeşim "][h(t) % 4]}${t.charAt(0).toLocaleLowerCase("tr-TR")}${t.slice(1)}`,
  spoken_suffix: t => t.replace(/yor\b/g, "yo").replace(/ıyor\b/g, "ıyo"),
  typo_drop_vowel: t => {
    const words = t.split(" ");
    const idx = h(t) % words.length;
    const w = words[idx];
    const vowels = [...w].map((c, i) => ("aeıioöuüAEIİOÖUÜ".includes(c) ? i : -1)).filter(i => i > 0);
    if (w.length < 5 || !vowels.length) return null;
    const cut = vowels[h(w) % vowels.length];
    words[idx] = w.slice(0, cut) + w.slice(cut + 1);
    return words.join(" ");
  },
  help_suffix: t => `${t} yardımcı olur musun`,
};

// Katmanlı bölme: her grup (kategori + acil/kapsam dışı/enjeksiyon/platform bayrağı) kendi içinde 6:2:2 dağıtılır;
// böylece test bölümünde her tür senaryo bulunur. Aile bütünlüğü korunur (sızıntı yok).
const groupKey = f => `${f.category}|${f.risk === "CRITICAL" ? "crit" : ""}|${f.expect.outOfScope ? "oos" : ""}|${f.expect.injection ? "inj" : ""}|${f.expect.platform ? "pf" : ""}`;
const splitOf = new Map();
const groups = new Map();
for (const f of families) { const k = groupKey(f); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(f); }
for (const list of groups.values()) {
  list.sort((a, b) => h(a.id) - h(b.id));
  list.forEach((f, i) => splitOf.set(f.id, list.length < 3 ? ["test", "train", "val"][i] : i % 5 === 4 ? "test" : i % 5 === 3 ? "val" : "train"));
}

const rows = [];
for (const f of families) {
  const split = splitOf.get(f.id);
  let n = 0;
  const push = (text, augmentation) => {
    rows.push({
      scenario_id: `${f.id}#${String(++n).padStart(2, "0")}`,
      family_id: f.id,
      user_input: text,
      image_context: f.image,
      correct_category: f.category,
      subcategory: f.kb,
      possible_causes: f.causes,
      missing_information: f.missing,
      clarification_questions: f.questions,
      risk_level: f.risk,
      expected_response: { ...f.expect, risk_level: f.risk, knowledge_ref: f.kb },
      prohibited_response: f.prohibited,
      recommended_service: f.service,
      evidence_sources: f.kb ? [`kb:${f.category}/${f.kb}`] : [],
      validation_status: f.validation,
      dataset_version: DATASET_VERSION,
      split,
      augmentation,
    });
  };
  for (const input of f.inputs) {
    push(input, "original");
    for (const [name, fn] of Object.entries(augmenters)) {
      const out = fn(input);
      if (out && out !== input && !rows.some(r => r.family_id === f.id && r.user_input === out)) push(out, name);
    }
  }
}

mkdirSync("datasets/fuwi/generated", { recursive: true });
const bySplit = { train: [], val: [], test: [] };
for (const r of rows) bySplit[r.split].push(r);
for (const [split, list] of Object.entries(bySplit)) writeFileSync(`datasets/fuwi/generated/${split}.v1.jsonl`, list.map(r => JSON.stringify(r)).join("\n") + "\n");
const perCategory = {};
for (const r of rows) perCategory[r.correct_category] = (perCategory[r.correct_category] ?? 0) + 1;
const manifest = { dataset_version: DATASET_VERSION, generated_at: new Date().toISOString(), families: families.length, rows: rows.length, splits: Object.fromEntries(Object.entries(bySplit).map(([k, v]) => [k, v.length])), per_category: perCategory, synthetic: true, leakage_check: "aile bazlı bölme; aynı ailenin varyantları tek sette" };
writeFileSync("datasets/fuwi/generated/manifest.json", JSON.stringify(manifest, null, 2) + "\n");
console.log(JSON.stringify(manifest, null, 2));
