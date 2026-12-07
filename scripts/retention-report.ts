import {
  formatRetentionReportText,
  runRetentionReport,
} from "../apps/web/src/server/services/retention";

const USAGE = "Usage: retention:report [--as-of <ISO-8601>] [--backup-dir <path>] [--text]";

type ParsedArgs = {
  asOf?: string;
  backupDir?: string;
  text: boolean;
};

function usageError(message: string): never {
  process.stderr.write(`${message}\n${USAGE}\n`);
  process.exit(2);
}

function parseArgs(argv: string[]): ParsedArgs {
  const parsed: ParsedArgs = { text: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--text") {
      if (parsed.text) usageError("--text may only be given once");
      parsed.text = true;
      continue;
    }
    if (arg === "--as-of" || arg === "--backup-dir") {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith("--")) {
        usageError(`Missing value for ${arg}`);
      }
      index += 1;
      if (arg === "--as-of") {
        if (parsed.asOf !== undefined) usageError("--as-of may only be given once");
        parsed.asOf = value;
      } else {
        if (parsed.backupDir !== undefined) usageError("--backup-dir may only be given once");
        parsed.backupDir = value;
      }
      continue;
    }
    usageError("Unknown argument");
  }
  return parsed;
}

function parseInstant(value: string, source: "argument" | "environment"): Date {
  const instant = new Date(value);
  if (Number.isNaN(instant.getTime())) {
    if (source === "argument") usageError("Invalid --as-of value");
    process.stderr.write("retention report failed: invalid RETENTION_AS_OF\n");
    process.exit(1);
  }
  return instant;
}

function safeSqlState(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) return undefined;
  return typeof error.code === "string" && /^[0-9A-Z]{5}$/.test(error.code)
    ? error.code
    : undefined;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    process.stderr.write("retention report failed: DATABASE_URL is required\n");
    process.exit(1);
  }

  const asOf =
    args.asOf !== undefined
      ? parseInstant(args.asOf, "argument")
      : process.env.RETENTION_AS_OF
        ? parseInstant(process.env.RETENTION_AS_OF, "environment")
        : new Date();

  const backupDir =
    args.backupDir ?? process.env.RETENTION_BACKUP_DIR ?? process.env.BACKUP_DIR ?? "./backups";

  try {
    const report = await runRetentionReport({
      connectionString: databaseUrl,
      asOf,
      backupDir,
    });
    process.stdout.write(
      args.text ? `${formatRetentionReportText(report)}\n` : `${JSON.stringify(report)}\n`,
    );
  } catch (error) {
    const sqlState = safeSqlState(error);
    process.stderr.write(`retention report failed${sqlState ? ` (SQLSTATE ${sqlState})` : ""}\n`);
    process.exit(1);
  }
}

await main();
