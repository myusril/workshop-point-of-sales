import { getAuth } from "./auth";

export type ProvisionUserInput = {
  email: string;
  name: string;
  password: string;
  isOwner?: boolean;
};

export type ProvisionUserResult = {
  userId: string;
  email: string;
  name: string;
  isOwner: boolean;
  created: boolean;
};

/**
 * Creates a credential user without going through the public sign-up route.
 * Only the bootstrap CLI and authorized staff-management calls use this.
 */
function readIsOwner(user: object): boolean {
  return "isOwner" in user && user.isOwner === true;
}

export async function provisionUser({
  email,
  name,
  password,
  isOwner = false,
}: ProvisionUserInput): Promise<ProvisionUserResult> {
  const normalizedEmail = email.trim().toLowerCase();
  const auth = getAuth();
  const context = await auth.$context;
  const existing = await context.internalAdapter.findUserByEmail(normalizedEmail, {
    includeAccounts: true,
  });

  if (existing) {
    return {
      userId: existing.user.id,
      email: existing.user.email,
      name: existing.user.name,
      isOwner: readIsOwner(existing.user),
      created: false,
    };
  }

  const user = await context.internalAdapter.createUser(
    {
      email: normalizedEmail,
      name: name.trim(),
      emailVerified: true,
      isOwner,
    },
    { method: "email-password" },
  );

  await context.internalAdapter.linkAccount({
    userId: user.id,
    providerId: "credential",
    accountId: user.id,
    password: await context.password.hash(password),
  });

  return {
    userId: user.id,
    email: user.email,
    name: user.name,
    isOwner: readIsOwner(user),
    created: true,
  };
}
