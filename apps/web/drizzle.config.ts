import { defineConfig } from "drizzle-kit";

const url = process.env.DATABASE_URL ?? "postgres://unused:unused@localhost:5432/unused";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db/schema.ts",
  out: "../../drizzle",
  dbCredentials: { url },
  strict: true,
  verbose: true,
});
