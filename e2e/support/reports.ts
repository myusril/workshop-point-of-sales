import { expect, type Page } from "@playwright/test";

const jakartaDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function jakartaToday(): string {
  const parts = jakartaDateFormatter.formatToParts(new Date());
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

export function currentJakartaMonthRange(): { from: string; to: string } {
  const today = jakartaToday();
  return { from: `${today.slice(0, 8)}01`, to: today };
}

export async function currentActorOutletId(page: Page): Promise<string> {
  const response = await page.request.get("/api/v1/me");
  expect(response.status()).toBe(200);
  const body = (await response.json()) as { data: { outlets: { id: string }[] } };
  const outletId = body.data.outlets[0]?.id;
  expect(outletId).toBeTruthy();
  return outletId!;
}

export async function expectXlsxExport(page: Page, href: string): Promise<void> {
  const response = await page.request.get(href);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain(
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(response.headers()["content-disposition"]).toContain(".xlsx");
  const body = await response.body();
  expect(body.byteLength).toBeGreaterThan(1_000);
}
