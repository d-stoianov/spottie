// Verifies every locale against en.json: same keys, the plural forms each
// language needs (Intl.PluralRules), identical {{placeholders}}, same array sizes.
// Usage: node scripts/i18n-check.mjs   (exit 1 on problems). See docs/I18N.md.
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL("../src/i18n/locales/", import.meta.url));
const load = (lng) => JSON.parse(readFileSync(`${dir}${lng}.json`, "utf8"));
const PLURAL = /_(zero|one|two|few|many|other)$/;

function flatten(obj, prefix = "", out = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}
const placeholders = (s) => [...String(s).matchAll(/{{\s*([\w.]+)[^}]*}}/g)].map((m) => m[1]).sort().join(",");

const en = flatten(load("en"));
const pluralBases = new Set(Object.keys(en).filter((k) => PLURAL.test(k)).map((k) => k.replace(PLURAL, "")));
const plainKeys = Object.keys(en).filter((k) => !PLURAL.test(k));

let problems = 0;
const report = (lng, msg) => {
  problems++;
  console.error(`  [${lng}] ${msg}`);
};

for (const file of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
  const lng = file.replace(".json", "");
  if (lng === "en") continue;
  const loc = flatten(load(lng));
  const categories = new Intl.PluralRules(lng).resolvedOptions().pluralCategories;
  const expected = new Set();

  for (const key of plainKeys) {
    expected.add(key);
    if (!(key in loc)) report(lng, `missing ${key}`);
    else if (Array.isArray(en[key])) {
      if (!Array.isArray(loc[key]) || loc[key].length !== en[key].length) report(lng, `${key} must be an array of ${en[key].length}`);
    } else if (placeholders(loc[key]) !== placeholders(en[key])) report(lng, `${key} placeholders differ: "${loc[key]}"`);
    else if (!String(loc[key]).trim()) report(lng, `${key} is empty`);
  }
  for (const base of pluralBases) {
    const ref = en[`${base}_other`] ?? en[`${base}_one`];
    for (const cat of categories) {
      const key = `${base}_${cat}`;
      expected.add(key);
      if (!(key in loc)) report(lng, `missing ${key} (plural form "${cat}")`);
      else if (placeholders(loc[key]) !== placeholders(ref)) report(lng, `${key} placeholders differ: "${loc[key]}"`);
    }
  }
  for (const key of Object.keys(loc)) if (!expected.has(key)) report(lng, `unused key ${key}`);
  console.log(`${lng}: ${Object.keys(loc).length} strings (${categories.join("/")})`);
}

if (problems) {
  console.error(`\n${problems} problem(s). en.json is the source of truth.`);
  process.exit(1);
}
console.log("All locales match en.json.");
