import { writeFileSync } from "node:fs"
const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
const regions = Array.from(letters).flatMap(a => Array.from(letters, b => a + b))
const catalog = Object.fromEntries(["en", "pl"].map(locale => {
  const names = new Intl.DisplayNames(locale, { type: "region" })
  const collator = new Intl.Collator(locale)
  const entries = regions.map(code => [code, names.of(code)])
  entries.sort((a, b) => collator.compare(a[1], b[1]))
  return [locale, Object.fromEntries(entries)]
}))
writeFileSync(new URL("../frontend/src/countries.json", import.meta.url), JSON.stringify(catalog, null, 2) + "\n")
