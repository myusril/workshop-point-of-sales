import { expect, test, type Locator, type Page } from "@playwright/test";
import { authFile } from "./support/paths";
import { currentActorOutletId } from "./support/reports";

test.describe.configure({ timeout: 300_000 });

const FILTER_ROUTES = [
  "/transactions",
  "/customers",
  "/inventory?view=katalog",
  "/inventory?view=stok",
  "/purchasing/suppliers",
  "/purchasing/purchase-orders",
  "/purchasing/payables",
  "/purchasing/aging",
  "/reports/daily-sales",
  "/reports/revenue",
  "/reports/stock",
  "/reports/void-log",
  "/reports/mechanic-workload",
] as const;

const VIEWPORTS = [
  { label: "390", width: 390, height: 844 },
  { label: "768", width: 768, height: 1024 },
  { label: "1024", width: 1024, height: 768 },
  { label: "1440", width: 1440, height: 900 },
] as const;

const THEMES = ["light", "dark"] as const;

const FILTER_PARAMS = ["q", "status", "paymentStatus", "from", "to", "supplierId", "lowStock"];

type Box = { x: number; y: number; width: number; height: number };

function overlaps(first: Box, second: Box): boolean {
  return !(
    first.x + first.width <= second.x ||
    second.x + second.width <= first.x ||
    first.y + first.height <= second.y ||
    second.y + second.height <= first.y
  );
}

/** Deterministic, decodable cursor (2000-01-01, nil UUID) for cursor-reset checks. */
function syntheticCursor(): string {
  return Buffer.from(
    JSON.stringify({
      v: 1,
      k: ["2000-01-01T00:00:00.000Z"],
      id: "00000000-0000-0000-0000-000000000000",
    }),
    "utf8",
  ).toString("base64url");
}

async function expectNoHorizontalOverflow(page: Page, label: string): Promise<void> {
  const metrics = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));
  expect(metrics.document, `document overflow on ${label}`).toBeLessThanOrEqual(
    metrics.viewport + 1,
  );
  expect(metrics.body, `body overflow on ${label}`).toBeLessThanOrEqual(metrics.viewport + 1);
}

async function openFilterPage(
  page: Page,
  path: string,
): Promise<{ bar: Locator; card: Locator; body: Locator }> {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const card = page.locator("[data-slot='index-list-card']");
  await expect(card, `one list card on ${path}`).toHaveCount(1);
  await expect(card).toBeVisible();
  const bar = card.locator("[data-slot='index-filter-bar']");
  await expect(bar, `one filter bar inside the list card on ${path}`).toHaveCount(1);
  await expect(bar).toBeVisible();
  const body = card.locator("[data-slot='index-list-body']");
  await expect(body, `one list body on ${path}`).toHaveCount(1);
  await expect(body).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(0, 0);
  return { bar, card, body };
}

async function expectSearchForm(bar: Locator, label: string): Promise<void> {
  await expect(bar, `one search form on ${label}`).toHaveCount(1);
  await expect(bar).toHaveAttribute("role", "search");
  await expect(bar.locator("form"), `no nested form on ${label}`).toHaveCount(0);
  const ariaLabel = await bar.getAttribute("aria-label");
  expect((ariaLabel ?? "").trim().length, `form aria-label on ${label}`).toBeGreaterThan(0);
}

async function expectNoApplyAction(bar: Locator, label: string): Promise<void> {
  await expect(
    bar.locator('[data-filter-action="apply"]'),
    `no apply action on ${label}`,
  ).toHaveCount(0);
  for (const name of ["Cari", "Terapkan", "Terapkan filter"]) {
    await expect(
      bar.getByRole("button", { name, exact: true }),
      `no ${name} button on ${label}`,
    ).toHaveCount(0);
  }
  await expect(bar.locator('[data-filter-action="reset"]'), `one reset on ${label}`).toHaveCount(1);
  await expect(
    bar.getByRole("button", { name: "Atur ulang", exact: true }),
    `reset accessible name on ${label}`,
  ).toHaveCount(1);
}

async function expectControlHeights(bar: Locator, label: string): Promise<void> {
  const controls = bar.locator(
    'input:not([type="hidden"]):not([type="checkbox"]), [data-slot="select-trigger"], [data-slot="filter-checkbox-control"]',
  );
  const count = await controls.count();
  expect(count, `filter controls on ${label}`).toBeGreaterThan(0);
  for (let index = 0; index < count; index += 1) {
    const box = await controls.nth(index).boundingBox();
    expect(box, `control box on ${label}`).not.toBeNull();
    if (!box) continue;
    expect(box.width, `control width on ${label}`).toBeGreaterThan(0);
    expect(Math.abs(box.height - 40), `control height on ${label}`).toBeLessThanOrEqual(1);
  }
}

async function expectLabelsAndIds(bar: Locator, label: string): Promise<void> {
  const unlabeled = await bar.evaluate((node) => {
    const controls = Array.from(
      node.querySelectorAll<HTMLElement>(
        'input:not([type="hidden"]):not([type="checkbox"]), [data-slot="select-trigger"], [data-slot="checkbox"]',
      ),
    );
    return controls
      .filter((control) => {
        const id = control.id;
        if (!id) return true;
        const explicit = node.querySelector(`label[for="${CSS.escape(id)}"]`);
        return !explicit && !control.closest("label");
      })
      .map((control) => control.id || control.tagName);
  });
  expect(unlabeled, `unlabeled filter controls on ${label}`).toEqual([]);

  const duplicateIds = await bar.evaluate((node) => {
    const ids = Array.from(node.querySelectorAll<HTMLElement>("[id]")).map((item) => item.id);
    return ids.filter((id, index) => ids.indexOf(id) !== index);
  });
  expect(duplicateIds, `duplicate filter ids on ${label}`).toEqual([]);

  const fields = bar.locator("[data-slot='filter-field']");
  const fieldCount = await fields.count();
  expect(fieldCount, `filter fields on ${label}`).toBeGreaterThan(0);
  for (let index = 0; index < fieldCount; index += 1) {
    const text = await fields.nth(index).innerText();
    expect(text.trim().length, `field label on ${label}`).toBeGreaterThan(0);
  }
}

async function expectToolbarLayout(bar: Locator, label: string): Promise<void> {
  const toolbar = bar.locator("[data-slot='index-filter-toolbar']");
  await expect(toolbar, `toolbar on ${label}`).toHaveCount(1);
  const fields = toolbar.locator("[data-slot='index-filter-fields']");
  await expect(fields, `fields container on ${label}`).toHaveCount(1);
  const reset = toolbar.locator('[data-filter-action="reset"]');
  await expect(reset, `reset inside toolbar on ${label}`).toHaveCount(1);

  const barBox = await bar.boundingBox();
  const toolbarBox = await toolbar.boundingBox();
  const fieldsBox = await fields.boundingBox();
  const resetBox = await reset.boundingBox();
  expect(barBox, `bar box on ${label}`).not.toBeNull();
  expect(toolbarBox, `toolbar box on ${label}`).not.toBeNull();
  expect(fieldsBox, `fields box on ${label}`).not.toBeNull();
  expect(resetBox, `reset box on ${label}`).not.toBeNull();
  if (!barBox || !toolbarBox || !fieldsBox || !resetBox) return;

  expect(fieldsBox.width, `fields fill the toolbar on ${label}`).toBeGreaterThan(0);
  expect(resetBox.x, `reset follows the fields on ${label}`).toBeGreaterThanOrEqual(
    fieldsBox.x + fieldsBox.width - 1,
  );
  expect(
    resetBox.x + resetBox.width,
    `reset stays inside the toolbar on ${label}`,
  ).toBeLessThanOrEqual(toolbarBox.x + toolbarBox.width + 1);
  expect(
    Math.abs(resetBox.y - (fieldsBox.y + 20)),
    `reset is inline at the toolbar end on ${label}`,
  ).toBeLessThanOrEqual(1);
  expect(fieldsBox.x, `fields start inside toolbar on ${label}`).toBeGreaterThanOrEqual(
    toolbarBox.x - 1,
  );

  // Top-level units: a search/select/checkbox field, or the date pair as one unit.
  const units = fields.locator(":scope > *");
  const unitCount = await units.count();
  expect(unitCount, `filter units on ${label}`).toBeGreaterThan(0);
  const entries: { box: Box; controlTop: number }[] = [];
  for (let index = 0; index < unitCount; index += 1) {
    const unit = units.nth(index);
    const box = await unit.boundingBox();
    expect(box, `filter unit box on ${label}`).not.toBeNull();
    if (!box) continue;
    const control = unit
      .locator(
        'input:not([type="hidden"]):not([type="checkbox"]), [data-slot="select-trigger"], [data-slot="filter-checkbox-control"]',
      )
      .first();
    const controlBox = await control.boundingBox();
    expect(controlBox, `unit control box on ${label}`).not.toBeNull();
    entries.push({ box, controlTop: controlBox?.y ?? box.y });
    expect(box.x, `unit starts inside the fields row on ${label}`).toBeGreaterThanOrEqual(
      fieldsBox.x - 1,
    );
    expect(box.x + box.width, `unit ends inside the fields row on ${label}`).toBeLessThanOrEqual(
      fieldsBox.x + fieldsBox.width + 1,
    );
    expect(box.width, `unit has width on ${label}`).toBeGreaterThan(0);
  }
  for (let index = 0; index < entries.length; index += 1) {
    for (let other = index + 1; other < entries.length; other += 1) {
      expect(
        overlaps(entries[index]!.box, entries[other]!.box),
        `filter units overlap on ${label}`,
      ).toBe(false);
    }
  }

  expect(
    Math.abs(resetBox.y - Math.min(...entries.map((entry) => entry.controlTop))),
    `reset aligns with the first control row on ${label}`,
  ).toBeLessThanOrEqual(1);

  // Every visual row fills the toolbar width and its labels/controls share one
  // top edge: no empty tracks, no ragged controls when a hint hangs below.
  const rows: { box: Box; controlTop: number }[][] = [];
  for (const entry of [...entries].sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x)) {
    const row = rows.find((items) => Math.abs(items[0]!.box.y - entry.box.y) <= 1);
    if (row) row.push(entry);
    else rows.push([entry]);
  }
  for (const row of rows) {
    row.sort((a, b) => a.box.x - b.box.x);
    const unitTops = row.map((entry) => entry.box.y);
    expect(
      Math.max(...unitTops) - Math.min(...unitTops),
      `unit tops align on ${label}`,
    ).toBeLessThanOrEqual(1);
    const controlTops = row.map((entry) => entry.controlTop);
    expect(
      Math.max(...controlTops) - Math.min(...controlTops),
      `control tops align on ${label}`,
    ).toBeLessThanOrEqual(1);
    for (let index = 1; index < row.length; index += 1) {
      const gap = row[index]!.box.x - (row[index - 1]!.box.x + row[index - 1]!.box.width);
      expect(gap, `normal field gap on ${label}`).toBeLessThanOrEqual(13);
      expect(gap, `non-negative field gap on ${label}`).toBeGreaterThanOrEqual(-1);
    }
    const right = Math.max(...row.map((entry) => entry.box.x + entry.box.width));
    expect(
      fieldsBox.x + fieldsBox.width - right,
      `last row fills the toolbar on ${label}`,
    ).toBeLessThanOrEqual(1);
  }
}

async function expectCardBody(bar: Locator, body: Locator, label: string): Promise<void> {
  const barBox = await bar.boundingBox();
  const bodyBox = await body.boundingBox();
  expect(barBox, `bar box on ${label}`).not.toBeNull();
  expect(bodyBox, `body box on ${label}`).not.toBeNull();
  if (!barBox || !bodyBox) return;
  expect(bodyBox.y, `body directly follows the toolbar on ${label}`).toBeGreaterThanOrEqual(
    barBox.y + barBox.height - 1,
  );
  expect(bodyBox.y - (barBox.y + barBox.height), `no empty band on ${label}`).toBeLessThanOrEqual(
    2,
  );
  expect(bodyBox.x, `body starts inside the card on ${label}`).toBeGreaterThanOrEqual(barBox.x - 1);

  const content = body.locator("[data-slot='table'], [data-slot='card']");
  expect(await content.count(), `table or empty state inside the card on ${label}`).toBeGreaterThan(
    0,
  );

  const directContainer = body.locator(":scope > :first-child[data-slot='table-container']");
  if ((await directContainer.count()) > 0) {
    const head = directContainer.locator("[data-slot='table-header']").first();
    const headBox = await head.boundingBox();
    expect(headBox, `table header on ${label}`).not.toBeNull();
    if (headBox) {
      expect(
        Math.abs(headBox.y - bodyBox.y),
        `divider sits directly on the table header on ${label}`,
      ).toBeLessThanOrEqual(2);
    }
  }
}

async function expectFocusVisible(bar: Locator, label: string): Promise<void> {
  const control = bar
    .locator('input[type="search"], input[type="date"], [data-slot="select-trigger"]')
    .first();
  await expect(control, `focusable control on ${label}`).toBeVisible();
  await control.focus();
  const style = await control.evaluate((node) => {
    const computed = getComputedStyle(node);
    return {
      boxShadow: computed.boxShadow,
      outlineStyle: computed.outlineStyle,
      outlineWidth: computed.outlineWidth,
    };
  });
  const hasRing =
    style.boxShadow !== "none" ||
    (style.outlineStyle !== "none" && Number.parseFloat(style.outlineWidth) > 0);
  expect(hasRing, `focus ring on ${label}`).toBe(true);
}

async function auditFilterPage(page: Page, path: string, label: string): Promise<void> {
  const { bar, body } = await openFilterPage(page, path);
  await expectNoHorizontalOverflow(page, label);
  await expectSearchForm(bar, label);
  await expectNoApplyAction(bar, label);
  await expectControlHeights(bar, label);
  await expectLabelsAndIds(bar, label);
  await expectToolbarLayout(bar, label);
  await expectCardBody(bar, body, label);
  await expectFocusVisible(bar, label);
}

async function applyOneFilter(page: Page): Promise<boolean> {
  const before = page.url();
  const bar = page.locator("[data-slot='index-filter-bar']");
  const search = bar.locator('input[type="search"]').first();
  if ((await search.count()) > 0) {
    await search.fill("wp17");
    await page.waitForURL((url) => url.searchParams.get("q") === "wp17", { timeout: 15_000 });
    return true;
  }
  const select = bar.locator("[data-slot='select-trigger']").first();
  if ((await select.count()) > 0) {
    await select.click();
    await page.getByRole("option").last().click();
    await page.waitForURL((url) => url.href !== before, { timeout: 15_000 });
    return true;
  }
  const date = bar.locator('input[type="date"]').first();
  if ((await date.count()) > 0) {
    await date.fill("2025-01-01");
    await page.waitForURL((url) => url.href !== before, { timeout: 15_000 });
    return true;
  }
  return false;
}

async function expectResetClears(page: Page, path: string): Promise<void> {
  const before = new URL(page.url());
  const applied = await applyOneFilter(page);
  if (!applied) return;

  const bar = page.locator("[data-slot='index-filter-bar']");
  const reset = bar.locator('[data-filter-action="reset"]');
  await expect(reset).toBeVisible();
  await reset.click();
  await page.waitForURL((url) => {
    const target = new URL(path, before.origin);
    if (url.pathname !== target.pathname) return false;
    for (const key of FILTER_PARAMS) {
      if (url.searchParams.has(key)) return false;
    }
    return !url.searchParams.has("cursor");
  });
  const params = new URL(page.url()).searchParams;
  for (const key of FILTER_PARAMS) expect(params.has(key), `reset clears ${key}`).toBe(false);
  expect(params.has("cursor"), "reset clears the cursor").toBe(false);
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
}

for (const viewport of VIEWPORTS) {
  for (const theme of THEMES) {
    test.describe(`filter card ${viewport.label} ${theme}`, () => {
      test.use({ storageState: authFile("owner") });

      test(`every list uses one card with an inline toolbar at ${viewport.label} ${theme}`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.addInitScript((selectedTheme) => {
          try {
            window.localStorage.setItem("workshop-pos-theme", selectedTheme);
          } catch {
            // localStorage may be unavailable before the document exists.
          }
        }, theme);

        await page.goto("/dashboard");
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        const dark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
        expect(dark, `theme applied at ${viewport.label}`).toBe(theme === "dark");

        for (const path of FILTER_ROUTES) {
          const label = `${path} @ ${viewport.label} ${theme}`;
          await auditFilterPage(page, path, label);
          await expectResetClears(page, path);
        }
      });
    });
  }
}

for (const theme of THEMES) {
  test.describe(`filter card 200% reflow ${theme}`, () => {
    test.use({ storageState: authFile("owner") });

    test(`every toolbar reflows without overflow at 200% ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: 640, height: 450 });
      await page.addInitScript((selectedTheme) => {
        try {
          window.localStorage.setItem("workshop-pos-theme", selectedTheme);
        } catch {
          // localStorage may be unavailable before the document exists.
        }
      }, theme);

      await page.goto("/dashboard");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const dark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
      expect(dark, `theme applied at 200% ${theme}`).toBe(theme === "dark");

      for (const path of FILTER_ROUTES) {
        await auditFilterPage(page, path, `${path} @ 200% ${theme}`);
      }
    });
  });
}

test.describe("auto-apply filters", () => {
  test.use({ storageState: authFile("owner") });

  test("search debounces, keeps focus, and Enter applies immediately", async ({ page }) => {
    await page.goto("/customers");
    const bar = page.locator("[data-slot='index-filter-bar']");
    const search = bar.getByLabel("Cari pelanggan");
    await expect(search).toBeVisible();

    await search.fill("Pelanggan E2E");
    await page.waitForURL((url) => url.searchParams.get("q") === "Pelanggan E2E", {
      timeout: 15_000,
    });
    await expect(search).toHaveValue("Pelanggan E2E");
    await expect(search).toBeFocused();
    await expect(page.locator("[data-slot='index-list-card']")).toHaveCount(1);
    await expect(page.getByRole("link", { name: /Pelanggan E2E/ }).first()).toBeVisible();

    await search.fill("E2E");
    await search.press("Enter");
    await page.waitForURL((url) => url.searchParams.get("q") === "E2E", { timeout: 15_000 });
    await expect(search).toHaveValue("E2E");
    await expect(search).toBeFocused();
  });

  test("select, checkbox, and date filters apply on change; reset clears everything", async ({
    page,
  }) => {
    await page.goto("/transactions");
    const bar = page.locator("[data-slot='index-filter-bar']");

    await page.locator("#transaction-status").click();
    await page.getByRole("option", { name: "Dibatalkan", exact: true }).click();
    await expect(page).toHaveURL(/status=void/);

    await page.locator("#transaction-payment-status").click();
    await page.getByRole("option", { name: "Lunas", exact: true }).click();
    await expect(page).toHaveURL(/paymentStatus=paid/);

    await page.locator("#transaction-from").fill("2026-01-01");
    await expect(page).toHaveURL(/from=2026-01-01/);
    await page.locator("#transaction-to").fill("2026-12-31");
    await expect(page).toHaveURL(/to=2026-12-31/);

    await bar.locator('[data-filter-action="reset"]').click();
    await page.waitForURL((url) => {
      if (url.pathname !== "/transactions") return false;
      for (const key of FILTER_PARAMS) if (url.searchParams.has(key)) return false;
      return true;
    });
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.getByLabel("Cari transaksi")).toBeFocused();

    await page.goto("/inventory?view=katalog");
    const inventoryBar = page.locator("[data-slot='index-filter-bar']");
    await inventoryBar.locator('label[for="inventory-include-inactive"]').click();
    await expect(page).toHaveURL(/includeInactive=true/);
    await expect(page).toHaveURL(/view=katalog/);
    await inventoryBar.locator('label[for="inventory-include-inactive"]').click();
    await page.waitForURL((url) => !url.searchParams.has("includeInactive"));
    await expect(page).toHaveURL(/view=katalog/);
  });

  test("the first filter change keeps every filter that arrived in the URL", async ({ page }) => {
    const cursor = syntheticCursor();
    await page.goto(
      `/transactions?status=void&paymentStatus=paid&from=2026-01-01&to=2026-12-31&cursor=${cursor}`,
    );
    const search = page.getByLabel("Cari transaksi");
    await search.fill("WP17KEEP");
    await page.waitForURL((url) => url.searchParams.get("q") === "WP17KEEP", { timeout: 15_000 });

    const params = new URL(page.url()).searchParams;
    expect(params.get("status"), "status survives the first change").toBe("void");
    expect(params.get("paymentStatus"), "payment status survives").toBe("paid");
    expect(params.get("from"), "start date survives").toBe("2026-01-01");
    expect(params.get("to"), "end date survives").toBe("2026-12-31");
    expect(params.has("cursor"), "first change still resets the cursor").toBe(false);
    await expect(page.locator("#transaction-status")).toContainText("Dibatalkan");
    await expect(page.locator("#transaction-payment-status")).toContainText("Lunas");
    await expect(page.locator("#transaction-from")).toHaveValue("2026-01-01");
    await expect(page.locator("#transaction-to")).toHaveValue("2026-12-31");
  });

  test("a report filter change keeps dates and void scope but drops a legacy outlet param", async ({
    page,
  }) => {
    await page.goto(
      "/reports/daily-sales?outletId=all&from=2026-01-01&to=2026-12-31&includeVoid=true",
    );
    await expect(page).not.toHaveURL(/outletId=/);
    await page.waitForLoadState("networkidle");
    const bar = page.locator("[data-slot='index-filter-bar']");
    await expect(bar.getByLabel("Outlet laporan")).toHaveCount(0);

    await page.locator("#report-from").fill("2026-01-02");
    await page.waitForURL((url) => url.searchParams.get("from") === "2026-01-02", {
      timeout: 15_000,
    });
    const params = new URL(page.url()).searchParams;
    expect(params.has("outletId"), "legacy outlet param stays removed").toBe(false);
    expect(params.get("to"), "report end date survives").toBe("2026-12-31");
    expect(params.get("includeVoid"), "void scope survives").toBe("true");
    expect(params.has("cursor")).toBe(false);
    await expect(page.locator("#report-include-void")).toBeChecked();
  });

  test("changing a filter resets the cursor", async ({ page }) => {
    const cursor = syntheticCursor();
    await page.goto(`/transactions?cursor=${cursor}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    await page.locator("#transaction-status").click();
    await page.getByRole("option", { name: "Dibatalkan", exact: true }).click();
    await page.waitForURL(
      (url) => url.searchParams.has("status") && !url.searchParams.has("cursor"),
    );
  });

  test("clearing a search during an in-flight request converges to the cleared URL", async ({
    page,
  }) => {
    await page.goto("/customers");
    const search = page.getByLabel("Cari pelanggan");
    await expect(search).toBeVisible();

    let markArrived: (() => void) | null = null;
    const arrived = new Promise<void>((resolve) => {
      markArrived = resolve;
    });
    let delayed = false;
    await page.route("**/customers**", async (route) => {
      const url = new URL(route.request().url());
      if (!delayed && url.searchParams.get("q") === "WP17RACE") {
        delayed = true;
        markArrived?.();
        await new Promise((resolve) => setTimeout(resolve, 1_200));
      }
      await route.continue();
    });

    await search.fill("WP17RACE");
    await arrived;
    await search.fill("");
    await expect(search).toHaveValue("");
    await expect(page).toHaveURL((url) => !url.searchParams.has("q"), { timeout: 20_000 });
    await expect(search).toBeFocused();
    await expect(page.locator("[data-slot='table-body'] tr").first()).toBeVisible();
    await page.unroute("**/customers**");
  });

  test("pagination keeps the active filter", async ({ page }) => {
    const token = `WP17PAGE${Date.now()}`;
    const outletId = await currentActorOutletId(page);
    for (let index = 0; index < 21; index += 1) {
      const response = await page.request.post(`/api/v1/outlets/${outletId}/customers`, {
        data: {
          name: `${token} ${index}`,
          phone: `0899${String(Date.now()).slice(-4)}${String(index).padStart(2, "0")}`,
        },
      });
      expect(response.status(), await response.text()).toBe(201);
    }

    await page.goto(`/customers?q=${token}`);
    await expect(page.getByRole("link", { name: new RegExp(token) }).first()).toBeVisible();
    const next = page.getByRole("link", { name: "Muat berikutnya" });
    await expect(next, "20-row page exposes the next cursor").toBeVisible();
    const href = (await next.getAttribute("href")) ?? "";
    expect(href, "next href keeps the search filter").toContain(`q=${token}`);

    await next.click();
    await page.waitForURL(
      (url) => url.searchParams.get("q") === token && url.searchParams.has("cursor"),
    );
    const rows = page.getByRole("link", { name: new RegExp(token) });
    const names = await rows.allInnerTexts();
    expect(names.length, "next page still shows matching rows").toBeGreaterThan(0);
    expect(
      names.every((name) => name.includes(token)),
      "next page stays filtered",
    ).toBe(true);
  });

  test("back and forward restore filter fields from the URL", async ({ page }) => {
    await page.goto("/purchasing/aging");
    const bucket = page.locator("#aging-bucket");
    await expect(bucket).toContainText("Semua bucket");

    await page
      .getByRole("link", { name: /1–30 hari/ })
      .first()
      .click();
    await page.waitForURL((url) => url.searchParams.get("bucket") === "overdue_1_30");
    await expect(bucket).toContainText("1–30 hari");

    await page.goBack();
    await page.waitForURL((url) => !url.searchParams.has("bucket"));
    await expect(bucket).toContainText("Semua bucket");

    await page.goForward();
    await page.waitForURL((url) => url.searchParams.get("bucket") === "overdue_1_30");
    await expect(bucket).toContainText("1–30 hari");
  });

  test("report filter toolbar lives inside the report card and clears filters on reset", async ({
    page,
  }) => {
    await page.goto("/reports/daily-sales");
    const card = page.locator("[data-slot='index-list-card']");
    const bar = card.locator("[data-slot='index-filter-bar']");
    await expect(bar).toHaveCount(1);
    await expect(bar.getByRole("button", { name: "Atur ulang" })).toBeVisible();
    await expect(bar.getByLabel("Outlet laporan")).toHaveCount(0);

    await bar.getByLabel("Sertakan void").check();
    await expect(page).toHaveURL(/includeVoid=true/);

    await bar.getByRole("button", { name: "Atur ulang" }).click();
    await page.waitForURL((url) => !url.searchParams.has("includeVoid"));
    expect(new URL(page.url()).searchParams.has("outletId")).toBe(false);
    await expect(bar.getByLabel("Sertakan void")).not.toBeChecked();

    await page.goto("/reports/stock?view=movements");
    const stockBar = page
      .locator("[data-slot='index-list-card']")
      .locator("[data-slot='index-filter-bar']");
    await stockBar.getByRole("button", { name: "Atur ulang" }).click();
    await page.waitForURL((url) => url.searchParams.get("view") === "movements");
    await expect(stockBar.locator("#report-from")).toBeVisible();
  });
});
