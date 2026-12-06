import { expect, test } from "@playwright/test";

test("health endpoint reports database readiness", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);
  const body = (await response.json()) as { data?: { status?: string; database?: string } };
  expect(body.data?.status).toBe("ok");
  expect(body.data?.database).toBe("ok");
});

test("unauthenticated profile request returns 401", async ({ request }) => {
  const response = await request.get("/api/v1/me");
  expect(response.status()).toBe(401);
  const body = (await response.json()) as { error?: { code?: string } };
  expect(body.error?.code).toBe("UNAUTHORIZED");
});

test("login page renders the staff sign-in form", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Workshop POS" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Masuk ke back office/i })).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByLabel("Kata sandi")).toBeVisible();
  await expect(page.getByRole("button", { name: /Masuk/i })).toBeVisible();
});
