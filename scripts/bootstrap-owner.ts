import { eq } from "drizzle-orm";
import { z } from "zod";
import { provisionUser } from "../apps/web/src/server/auth-users";
import { resetAuthCache } from "../apps/web/src/server/auth";
import { closeDb, getDb } from "../apps/web/src/server/db/index";
import { users } from "../apps/web/src/server/db/schema";

const bootstrapSchema = z.object({
  BOOTSTRAP_OWNER_EMAIL: z.email(),
  BOOTSTRAP_OWNER_NAME: z.string().trim().min(1).max(120),
  BOOTSTRAP_OWNER_PASSWORD: z.string().min(12).max(128),
});

async function main(): Promise<void> {
  const parsed = bootstrapSchema.safeParse(process.env);
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map((issue) => issue.path.join(".")))];
    throw new Error(
      `Missing or invalid bootstrap environment: ${fields.join(", ")}. Set BOOTSTRAP_OWNER_EMAIL, BOOTSTRAP_OWNER_NAME, BOOTSTRAP_OWNER_PASSWORD.`,
    );
  }

  const { BOOTSTRAP_OWNER_EMAIL, BOOTSTRAP_OWNER_NAME, BOOTSTRAP_OWNER_PASSWORD } = parsed.data;
  const email = BOOTSTRAP_OWNER_EMAIL.trim().toLowerCase();
  const db = getDb();

  const existingOwner = await db
    .select({ id: users.id, email: users.email })
    .from(users)
    .where(eq(users.isOwner, true))
    .limit(1);

  if (existingOwner[0]) {
    if (existingOwner[0].email === email) {
      console.log("Owner already exists; nothing to do.");
      return;
    }
    throw new Error("An Owner already exists. Bootstrap is a one-time operation.");
  }

  const result = await provisionUser({
    email,
    name: BOOTSTRAP_OWNER_NAME,
    password: BOOTSTRAP_OWNER_PASSWORD,
    isOwner: true,
  });

  if (!result.created) {
    throw new Error("A non-owner account already uses the bootstrap email.");
  }

  console.log("Owner account created.");
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "Bootstrap failed");
    process.exitCode = 1;
  })
  .finally(async () => {
    resetAuthCache();
    await closeDb();
  });
