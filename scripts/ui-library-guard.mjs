#!/usr/bin/env node
// Executable UI-library compliance guard.
//
// Manifest-based: every file under apps/{web,mobile}/src/components/ui must be
// recorded in docs/design/ui-library.md with its pinned upstream source, its
// upstream SHA-256, and its current local SHA-256. Raw visual controls outside
// components/ui are rejected for web JSX and for mobile react-native imports.
//
// Flags:
//   --root <dir>       repository root (default: cwd)
//   --manifest <path>  manifest markdown, relative to root (default docs/design/ui-library.md)
//   --print-hashes     print path/localSha256 pairs; never writes
//   --self-test        run scripts/fixtures/ui-library fixtures and assert results
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import ts from "typescript";

const WEB_UI_ROOT = "apps/web/src/components/ui/";
const WEB_HOOKS_ROOT = "apps/web/src/hooks/";
const MOBILE_UI_ROOT = "apps/mobile/src/components/ui/";
const WEB_SCAN_ROOTS = ["apps/web/src/components", "apps/web/src/app"];
const MOBILE_SCAN_ROOTS = [
  "apps/mobile/src/components",
  "apps/mobile/src/app",
  "apps/mobile/src/features",
];
const FORBIDDEN_WEB_TAGS = new Set(["button", "select", "textarea", "dialog"]);
const FORBIDDEN_MOBILE_IMPORTS = new Set([
  "ActivityIndicator",
  "Pressable",
  "Alert",
  "Text",
  "View",
  "TouchableOpacity",
  "TouchableHighlight",
  "TextInput",
  "Switch",
  "Modal",
]);
const ALLOWED_ADAPTATIONS = new Set([
  "import-paths",
  "cn-helper",
  "prettier",
  "type-only-imports",
  "table-a11y",
  "height-parity",
  "toast-shadow-token",
  "card-web-omitted",
  "localized-labels",
  "a11y-defaults",
]);
const SHA_RE = /^[0-9a-f]{64}$/;
const MANIFEST_RE = /^```json ui-library-manifest[ \t]*\r?\n([\s\S]*?)\r?\n```[ \t]*$/gm;

function parseArgs(argv) {
  const options = {
    root: process.cwd(),
    manifest: "docs/design/ui-library.md",
    printHashes: false,
    selfTest: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--print-hashes") options.printHashes = true;
    else if (arg === "--self-test") options.selfTest = true;
    else if (arg === "--root") options.root = argv[++i];
    else if (arg === "--manifest") options.manifest = argv[++i];
    else if (arg === "--help" || arg === "-h") {
      console.log(
        "usage: node scripts/ui-library-guard.mjs [--root dir] [--manifest path] [--print-hashes] [--self-test]",
      );
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${arg}`);
      process.exit(2);
    }
  }
  return options;
}

function toPosix(path) {
  return path.split(sep).join("/");
}

function sha256(content) {
  return createHash("sha256").update(content).digest("hex");
}

function readManifest(root, manifestPath) {
  const absolute = join(root, manifestPath);
  if (!existsSync(absolute)) {
    return { error: `Manifest not found: ${manifestPath}`, manifest: null };
  }
  const text = readFileSync(absolute, "utf8");
  const blocks = [...text.matchAll(MANIFEST_RE)];
  if (blocks.length !== 1) {
    return {
      error: `Expected exactly one \`\`\`json ui-library-manifest block, found ${blocks.length}`,
      manifest: null,
    };
  }
  try {
    return { error: null, manifest: JSON.parse(blocks[0][1]) };
  } catch (error) {
    return { error: `Manifest JSON is invalid: ${error.message}`, manifest: null };
  }
}

function walk(directory, root, extensions) {
  if (!existsSync(directory)) return [];
  const files = [];
  for (const entry of readdirSync(directory)) {
    const absolute = join(directory, entry);
    const stat = statSync(absolute);
    if (stat.isDirectory()) files.push(...walk(absolute, root, extensions));
    else if (extensions.some((extension) => entry.endsWith(extension))) {
      files.push(toPosix(relative(root, absolute)));
    }
  }
  return files;
}

function lineOf(source, position) {
  return source.getLineAndCharacterOfPosition(position).line + 1;
}

function scanWebFile(root, path, violations) {
  const source = ts.createSourceFile(
    path,
    readFileSync(join(root, path), "utf8"),
    ts.ScriptTarget.Latest,
    true,
    path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );

  function visit(node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tagName = node.tagName;
      if (ts.isIdentifier(tagName)) {
        const tag = tagName.text;
        let forbidden = FORBIDDEN_WEB_TAGS.has(tag);
        if (tag === "input") {
          const typeAttribute = node.attributes.properties.find(
            (property) =>
              ts.isJsxAttribute(property) &&
              property.name.getText(source) === "type" &&
              property.initializer !== undefined &&
              ts.isStringLiteral(property.initializer),
          );
          forbidden = !(
            typeAttribute &&
            ts.isStringLiteral(typeAttribute.initializer) &&
            typeAttribute.initializer.text === "hidden"
          );
        }
        if (forbidden) {
          violations.push(
            `${path}:${lineOf(source, tagName.getStart(source))} raw <${tag}> outside components/ui`,
          );
        }
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(source);
}

function scanMobileFile(root, path, violations) {
  const source = ts.createSourceFile(
    path,
    readFileSync(join(root, path), "utf8"),
    ts.ScriptTarget.Latest,
    true,
    path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );

  function visit(node) {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      if (node.moduleSpecifier.text === "react-native" && node.importClause) {
        if (!node.importClause.isTypeOnly) {
          const bindings = node.importClause.namedBindings;
          if (bindings && ts.isNamedImports(bindings)) {
            for (const element of bindings.elements) {
              if (element.isTypeOnly) continue;
              if (!FORBIDDEN_MOBILE_IMPORTS.has(element.name.text)) continue;
              violations.push(
                `${path}:${lineOf(source, element.getStart(source))} value import { ${element.name.text} } from "react-native"`,
              );
            }
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(source);
}

function inside(path, root) {
  return path.startsWith(root);
}

function validateManifest(root, manifest, violations) {
  const entries = [];
  if (!manifest || typeof manifest !== "object") {
    violations.push("Manifest root must be an object");
    return { web: [], mobile: [] };
  }
  if (manifest.schemaVersion !== 1) {
    violations.push("Manifest schemaVersion must be 1");
  }
  for (const section of ["web", "mobile"]) {
    const list = manifest[section];
    if (!Array.isArray(list)) {
      violations.push(`Manifest "${section}" must be an array`);
      continue;
    }
    for (const entry of list) {
      const prefix = `${section} entry`;
      if (!entry || typeof entry !== "object") {
        violations.push(`${prefix} must be an object`);
        continue;
      }
      const path = entry.path;
      if (typeof path !== "string" || path.length === 0) {
        violations.push(`${prefix} is missing path`);
        continue;
      }
      entries.push({ section, entry, path });
      const absolute = join(root, path);
      if (!existsSync(absolute) || !statSync(absolute).isFile()) {
        violations.push(`${path}: manifest path does not exist`);
        continue;
      }
      const validRoot =
        section === "web"
          ? inside(path, WEB_UI_ROOT) || inside(path, WEB_HOOKS_ROOT)
          : inside(path, MOBILE_UI_ROOT);
      if (!validRoot) {
        violations.push(`${path}: manifest path is outside the allowed ${section} UI root`);
      }
      const upstream = entry.upstream;
      if (
        typeof upstream !== "string" ||
        !(
          (section === "web" &&
            (upstream.startsWith("https://ui.shadcn.com/r/styles/new-york-v4/") ||
              upstream.startsWith("https://ui.shadcn.com/r/styles/new-york-v4/hooks/"))) ||
          (section === "mobile" &&
            /^https:\/\/raw\.githubusercontent\.com\/gluestack\/gluestack-ui\/[0-9a-f]{40}\//.test(
              upstream,
            ))
        )
      ) {
        violations.push(`${path}: upstream is not a pinned ${section} source URL`);
      }
      if (typeof entry.upstreamSha256 !== "string" || !SHA_RE.test(entry.upstreamSha256)) {
        violations.push(`${path}: upstreamSha256 must be 64 lowercase hex characters`);
      }
      if (!Array.isArray(entry.adaptations)) {
        violations.push(`${path}: adaptations must be an array`);
      } else {
        for (const adaptation of entry.adaptations) {
          if (!ALLOWED_ADAPTATIONS.has(adaptation)) {
            violations.push(`${path}: unknown adaptation tag "${adaptation}"`);
          }
        }
      }
      if (typeof entry.localSha256 !== "string" || !SHA_RE.test(entry.localSha256)) {
        violations.push(`${path}: localSha256 must be 64 lowercase hex characters`);
      } else {
        const actual = sha256(readFileSync(absolute));
        if (actual !== entry.localSha256) {
          violations.push(
            `${path}: localSha256 mismatch (expected ${entry.localSha256}, actual ${actual})`,
          );
        }
      }
    }
  }

  const seen = new Set();
  for (const { path } of entries) {
    if (seen.has(path)) violations.push(`${path}: duplicate manifest entry`);
    seen.add(path);
  }

  for (const rootPath of [WEB_UI_ROOT, MOBILE_UI_ROOT]) {
    for (const file of walk(join(root, rootPath), root, [".ts", ".tsx"])) {
      if (!seen.has(file)) violations.push(`${file}: UI file is not listed in the manifest`);
    }
  }

  return {
    web: entries.filter((entry) => entry.section === "web"),
    mobile: entries.filter((entry) => entry.section === "mobile"),
  };
}

export function runGuard({ root, manifest: manifestPath }) {
  const violations = [];
  const { error, manifest } = readManifest(root, manifestPath);
  if (error) violations.push(error);

  const { web: webEntries, mobile: mobileEntries } = validateManifest(root, manifest, violations);

  const webSources = WEB_SCAN_ROOTS.flatMap((scanRoot) =>
    walk(join(root, scanRoot), root, [".ts", ".tsx"]).filter(
      (file) =>
        !inside(file, WEB_UI_ROOT) &&
        !inside(file, "apps/web/src/app/api/") &&
        !file.includes("/components/ui/"),
    ),
  );
  for (const file of new Set(webSources)) scanWebFile(root, file, violations);

  const mobileSources = MOBILE_SCAN_ROOTS.flatMap((scanRoot) =>
    walk(join(root, scanRoot), root, [".ts", ".tsx"]).filter(
      (file) => !inside(file, MOBILE_UI_ROOT) && !file.includes("/components/ui/"),
    ),
  );
  for (const file of new Set(mobileSources)) scanMobileFile(root, file, violations);

  const counts = {
    webManifest: webEntries.length,
    mobileManifest: mobileEntries.length,
    webSources: new Set(webSources).size,
    mobileSources: new Set(mobileSources).size,
    violations: violations.length,
  };
  return { violations, counts };
}

function fixtureRoot(name) {
  return join(process.cwd(), "scripts", "fixtures", "ui-library", name);
}

const SELF_TEST_FIXTURES = [
  { name: "positive", expected: 0 },
  { name: "negative-web-button", expected: 1 },
  { name: "negative-web-select", expected: 1 },
  { name: "negative-web-input", expected: 1 },
  { name: "negative-mobile-alert", expected: 1 },
  { name: "negative-mobile-activity", expected: 1 },
  { name: "negative-mobile-text", expected: 1 },
  { name: "negative-manifest-unlisted", expected: 1 },
  { name: "negative-manifest-hash", expected: 1 },
  { name: "negative-manifest-adaptation", expected: 1 },
];

function selfTest() {
  let failed = 0;
  for (const fixture of SELF_TEST_FIXTURES) {
    const root = fixtureRoot(fixture.name);
    const result = runGuard({
      root,
      manifest: "docs/design/ui-library.md",
    });
    const exitCode = result.violations.length > 0 ? 1 : 0;
    const ok = exitCode === fixture.expected;
    if (!ok) failed += 1;
    const first = result.violations[0] ? ` — ${result.violations[0]}` : "";
    console.log(
      `${ok ? "PASS" : "FAIL"} ${fixture.name}: exit ${exitCode} (expected ${fixture.expected})${first}`,
    );
  }
  if (failed > 0) {
    console.error(`${failed} fixture(s) failed`);
    process.exit(1);
  }
  console.log(`OK: ${SELF_TEST_FIXTURES.length} fixtures passed`);
}

function printHashes(root, manifestPath) {
  const { error, manifest } = readManifest(root, manifestPath);
  if (error) {
    console.error(error);
    process.exit(1);
  }
  for (const section of ["web", "mobile"]) {
    for (const entry of manifest[section] ?? []) {
      const absolute = join(root, entry.path);
      if (!existsSync(absolute)) {
        console.error(`${entry.path} missing`);
        process.exit(1);
      }
      console.log(`${entry.path} ${sha256(readFileSync(absolute))}`);
    }
  }
}

const options = parseArgs(process.argv.slice(2));

if (options.selfTest) {
  selfTest();
} else if (options.printHashes) {
  printHashes(options.root, options.manifest);
} else {
  const { violations, counts } = runGuard(options);
  for (const violation of violations) console.error(`- ${violation}`);
  console.log(
    `ui-library-guard: web manifest ${counts.webManifest}, mobile manifest ${counts.mobileManifest}, scanned ${counts.webSources} web + ${counts.mobileSources} mobile source files, ${counts.violations} violation(s)`,
  );
  process.exit(counts.violations === 0 ? 0 : 1);
}
