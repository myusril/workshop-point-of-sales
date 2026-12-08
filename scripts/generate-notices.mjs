#!/usr/bin/env node
/**
 * Regenerate a third-party notice report from the production lockfile.
 * Output goes to licenses-output/ by default (gitignored); release packaging
 * copies the result into the handover documentation.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const lock = JSON.parse(fs.readFileSync(path.join(root, "package-lock.json"), "utf8"));

const outIndex = process.argv.indexOf("--out");
const outFile =
  outIndex === -1
    ? path.join(root, "licenses-output/THIRD_PARTY_NOTICES.generated.md")
    : path.resolve(process.cwd(), process.argv[outIndex + 1]);

const packages = [];
for (const [key, entry] of Object.entries(lock.packages)) {
  if (!key || entry.dev || entry.link) continue;
  const marker = "node_modules/";
  const index = key.lastIndexOf(marker);
  if (index === -1) continue;
  const name = key.slice(index + marker.length);
  packages.push({ name, version: entry.version ?? "?", license: entry.license ?? "UNKNOWN" });
}

packages.sort((left, right) => left.name.localeCompare(right.name));

const lines = [
  "# Generated Third-Party Notices",
  "",
  "Generated from `package-lock.json` by `npm run license:notices`.",
  "Review and merge the relevant entries into the handover notice set at release.",
  "",
  `Packages: ${packages.length}`,
  "",
  "| Package | Version | License |",
  "|---|---|---|",
  ...packages.map((pkg) => `| ${pkg.name} | ${pkg.version} | ${pkg.license} |`),
  "",
  "## Assets",
  "",
  "| Asset | License |",
  "|---|---|",
  "| Inter variable font (`@fontsource-variable/inter`) | OFL-1.1 |",
  "| unDraw illustrations (8 SVGs, web + mobile; `apps/web/public/illustrations/` and `apps/mobile/assets/illustrations/`) | unDraw License, Copyright 2026 Katerina Limpitsouni; no AI/ML training; no pack redistribution; no CDN |",
  "",
];

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, lines.join("\n"), "utf8");
console.log(`Wrote ${path.relative(process.cwd(), outFile)}`);
