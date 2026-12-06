import { betterAuth } from "better-auth";
import type { Auth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { bearer } from "better-auth/plugins";
import { getDb } from "./db/index";
import { schema } from "./db/schema";
import { getEnv } from "./env";

let authInstance: Auth | undefined;

/**
 * Better Auth is created lazily: the pool is constructed without connecting,
 * so importing this module during a Next.js build never opens a socket.
 */
export function getAuth(): Auth {
  if (!authInstance) {
    const env = getEnv();
    // Better Auth's generic inference narrows to the literal options object;
    // the exported `Auth` shape is the supported public contract (the plugin
    // API surface is not needed by server services).
    const instance = betterAuth({
      appName: "Workshop POS",
      secret: env.BETTER_AUTH_SECRET,
      baseURL: env.BETTER_AUTH_URL,
      database: drizzleAdapter(getDb(), {
        provider: "pg",
        schema,
        usePlural: true,
      }),
      emailAndPassword: {
        enabled: true,
        disableSignUp: true,
        minPasswordLength: 12,
        maxPasswordLength: 128,
      },
      user: {
        additionalFields: {
          isOwner: {
            type: "boolean",
            required: false,
            defaultValue: false,
            input: false,
          },
        },
      },
      session: {
        expiresIn: env.SESSION_TTL_DAYS * 24 * 60 * 60,
        updateAge: 24 * 60 * 60,
      },
      advanced: {
        database: { generateId: "uuid" },
        useSecureCookies: env.NODE_ENV === "production",
        cookiePrefix: "workshop-pos",
      },
      trustedOrigins: [
        env.BETTER_AUTH_URL,
        ...env.BETTER_AUTH_TRUSTED_ORIGINS.split(",")
          .map((origin) => origin.trim())
          .filter(Boolean),
      ],
      telemetry: { enabled: false },
      plugins: [bearer()],
      rateLimit: {
        enabled: env.NODE_ENV !== "test",
        window: 60,
        max: 20,
      },
    });
    authInstance = instance as unknown as Auth;
  }
  return authInstance;
}

/** Test helper: dispose the memoised auth instance. */
export function resetAuthCache(): void {
  authInstance = undefined;
}
