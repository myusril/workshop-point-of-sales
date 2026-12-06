#!/usr/bin/env node
/**
 * Permissive-license gate.
 *
 * The audited set is the code that is distributed with the application:
 * production lockfile dependencies (minus workspace links) plus every package
 * inside the Next.js standalone output when it exists. Development-only
 * packages are not distributed and are reported separately.
 *
 * Build-time tooling that lives only in the repository (Tailwind's Lightning
 * CSS compiler, browserslist data, optional sharp binaries) is classified with
 * an explicit reason and must be absent from the standalone output.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const standaloneDir = path.join(root, "apps/web/.next/standalone");

const ALLOWED = new Set([
  "MIT",
  "MIT-0",
  "Apache-2.0",
  "ISC",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "0BSD",
  "BlueOak-1.0.0",
  "CC0-1.0",
  "Unlicense",
  "Python-2.0",
  "OFL-1.1",
  "PostgreSQL",
  "Zlib",
]);

const BUILD_ONLY = [
  {
    name: "caniuse-lite",
    reason: "Build-time browser compatibility data; not shipped in the server bundle.",
    matches: (name) => name === "caniuse-lite",
  },
  {
    name: "lightningcss",
    reason: "Tailwind 4 build-time CSS compiler; not shipped in the server bundle.",
    matches: (name) => name === "lightningcss" || name.startsWith("lightningcss-"),
  },
  {
    name: "sharp",
    reason:
      "Optional native image binaries. Image optimization is disabled and the binaries are excluded from the standalone output.",
    matches: (name) => name === "sharp" || name.startsWith("@img/sharp-"),
  },
];

function tokenizeLicenseExpression(expression) {
  return expression.match(/\(|\)|[A-Za-z0-9.+-]+/g) ?? [];
}

/**
 * Evaluate an SPDX license expression against the allowlist.
 *
 * OR passes when at least one alternative is allowed; AND requires every part.
 * A WITH exception is rejected unless the base license is allowed and the
 * exception is explicitly present in ALLOWED (none are today). This means a
 * dual "(BSD-3-Clause OR GPL-2.0)" is accepted under BSD-3-Clause, while a
 * GPL-only expression still fails.
 */
function isAllowedExpression(expression) {
  const tokens = tokenizeLicenseExpression(expression);
  let index = 0;

  const peek = () => tokens[index];
  const consume = () => tokens[index++];

  function parsePrimary() {
    const token = consume();
    if (!token) return false;
    if (token === "(") {
      const value = parseOr();
      if (consume() !== ")") return false;
      return value;
    }
    if (token === ")" || token === "WITH") return false;
    return ALLOWED.has(token);
  }

  function parseAnd() {
    let value = parsePrimary();
    while (peek() === "AND") {
      consume();
      const right = parsePrimary();
      value = value && right;
    }
    return value;
  }

  function parseOr() {
    let value = parseAnd();
    while (peek() === "OR") {
      consume();
      const right = parseAnd();
      value = value || right;
    }
    return value;
  }

  const allowed = parseOr();
  return index === tokens.length && allowed;
}

function readLock() {
  return JSON.parse(fs.readFileSync(path.join(root, "package-lock.json"), "utf8"));
}

function packageNameFromLockKey(key) {
  const marker = "node_modules/";
  const index = key.lastIndexOf(marker);
  return index === -1 ? key : key.slice(index + marker.length);
}

function classifyBuildOnly(name) {
  return BUILD_ONLY.find((entry) => entry.matches(name));
}

function auditLockEntry(key, entry) {
  if (!key || !key.includes("node_modules/")) return null;
  const name = packageNameFromLockKey(key);
  if (name.startsWith("@workshop/")) return null;
  return {
    name,
    version: entry.version ?? "workspace",
    license: entry.license ?? "MISSING",
    dev: Boolean(entry.dev),
    optional: Boolean(entry.optional),
    link: Boolean(entry.link),
    source: "lockfile",
  };
}

function scanStandalone() {
  if (!fs.existsSync(standaloneDir)) return [];
  const found = new Map();

  function visit(dir) {
    for (const dirent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!dirent.isDirectory()) continue;
      if (dirent.name === ".next") continue;
      const full = path.join(dir, dirent.name);
      if (dirent.name === "node_modules") {
        for (const packageName of fs.readdirSync(full)) {
          if (packageName.startsWith("@")) {
            const scopeDir = path.join(full, packageName);
            for (const nested of fs.readdirSync(scopeDir)) {
              collect(path.join(scopeDir, nested, "package.json"));
            }
          } else {
            collect(path.join(full, packageName, "package.json"));
          }
        }
        continue;
      }
      visit(full);
    }
  }

  function collect(packageJsonPath) {
    if (!fs.existsSync(packageJsonPath)) return;
    try {
      const manifest = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"));
      if (!manifest.name) return;
      found.set(`${manifest.name}@${manifest.version ?? "?"}`, {
        name: manifest.name,
        version: manifest.version ?? "?",
        license: manifest.license ?? "MISSING",
        source: "standalone",
      });
    } catch {
      found.set(packageJsonPath, {
        name: packageJsonPath,
        version: "?",
        license: "UNREADABLE",
        source: "standalone",
      });
    }
  }

  visit(standaloneDir);
  return [...found.values()];
}

function audit(packages, { strict }) {
  const failures = [];
  const buildOnly = [];
  const allowed = [];

  for (const pkg of packages) {
    if (pkg.link) continue;
    if (pkg.dev) continue;
    if (pkg.license === "MISSING") {
      failures.push({ ...pkg, reason: "No license metadata" });
      continue;
    }
    if (isAllowedExpression(pkg.license)) {
      allowed.push(pkg);
      continue;
    }
    if (!strict) {
      const excluded = classifyBuildOnly(pkg.name);
      if (excluded) {
        buildOnly.push({ ...pkg, reason: excluded.reason });
        continue;
      }
    }
    failures.push({ ...pkg, reason: "License is not on the allowlist" });
  }

  return { failures, buildOnly, allowed };
}

function loadFixture(file) {
  const fixture = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), file), "utf8"));
  if (!Array.isArray(fixture)) throw new Error("Fixture must be a JSON array");
  return fixture.map((entry) => ({
    name: entry.name ?? "fixture",
    version: entry.version ?? "0.0.0",
    license: entry.license ?? "MISSING",
    dev: Boolean(entry.dev),
    optional: Boolean(entry.optional),
    link: Boolean(entry.link),
    source: "fixture",
  }));
}

function main() {
  const fixtureIndex = process.argv.indexOf("--fixture");
  const fixtureFile = fixtureIndex === -1 ? null : process.argv[fixtureIndex + 1];
  if (fixtureIndex !== -1 && !fixtureFile) {
    console.error("--fixture requires a JSON file path");
    process.exit(2);
  }

  const lock = readLock();
  const lockPackages = Object.entries(lock.packages)
    .map(([key, entry]) => auditLockEntry(key, entry))
    .filter(Boolean);

  const lockResult = audit(lockPackages, { strict: false });
  const standalonePackages = scanStandalone();
  const standaloneResult = audit(standalonePackages, { strict: true });

  let fixtureResult = { failures: [], buildOnly: [], allowed: [] };
  if (fixtureFile) {
    fixtureResult = audit(loadFixture(fixtureFile), { strict: true });
  }

  const failures = [
    ...lockResult.failures,
    ...standaloneResult.failures,
    ...fixtureResult.failures,
  ];

  console.log(`Allowed production packages: ${lockResult.allowed.length}`);
  console.log(`Standalone packages audited: ${standalonePackages.length}`);
  if (lockResult.buildOnly.length > 0) {
    console.log("Build-only / optional exclusions (must not be distributed):");
    for (const entry of lockResult.buildOnly) {
      console.log(`  - ${entry.name}@${entry.version} (${entry.license}): ${entry.reason}`);
    }
  }

  if (failures.length > 0) {
    console.error("\nLicense audit FAILED:");
    for (const failure of failures) {
      console.error(
        `  - ${failure.name}@${failure.version} (${failure.license}) [${failure.source}]: ${failure.reason}`,
      );
    }
    process.exit(1);
  }

  console.log("\nLicense audit passed.");
}

main();
