import { expect, test, type Locator, type Page } from "@playwright/test";
import { authFile } from "./support/paths";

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
  { label: "390", width: 390, height: 844, columns: 1 },
  { label: "768", width: 768, height: 1024, columns: 2 },
  { label: "1024", width: 1024, height: 768, columns: 3 },
  { label: "1440", width: 1440, height: 900, columns: 4 },
] as const;

const THEMES = ["light", "dark"] as const;

type Box = { x: number; y: number; width: number; height: number };

function overlaps(first: Box, second: Box): boolean {
  return !(
    first.x + first.width <= second.x ||
    second.x + second.width <= first.x ||
    first.y + first.height <= second.y ||
    second.y + second.height <= first.y
  );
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

async function openFilterPage(page: Page, path: string): Promise<Locator> {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const bar = page.locator("[data-slot='index-filter-bar']");
  await expect(bar, `one filter bar on ${path}`).toHaveCount(1);
  await expect(bar).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(0, 0);
  return bar;
}

async function expectSingleSearchForm(bar: Locator, label: string): Promise<void> {
  const forms = bar.locator("form");
  await expect(forms, `one form on ${label}`).toHaveCount(1);
  const form = forms.first();
  await expect(form).toHaveAttribute("role", "search");
  await expect(form).toHaveAttribute("method", "get");
  const ariaLabel = await form.getAttribute("aria-label");
  expect((ariaLabel ?? "").trim().length, `form aria-label on ${label}`).toBeGreaterThan(0);
}

async function expectGridColumns(bar: Locator, columns: number, label: string): Promise<void> {
  const grid = bar.locator("[data-slot='index-filter-fields']");
  await expect(grid).toHaveCount(1);
  const actual = await grid.evaluate((node) => {
    const template = getComputedStyle(node).gridTemplateColumns;
    return template.split(" ").filter(Boolean).length;
  });
  expect(actual, `filter columns on ${label}`).toBe(columns);
}

async function expectControlHeights(bar: Locator, label: string): Promise<void> {
  const controls = bar.locator(
    'input:not([type="hidden"]):not([type="checkbox"]), [data-slot="select-trigger"], [data-slot="filter-checkbox-control"]',
  );
  const count = await controls.count();
  expect(count, `filter controls on ${label}`).toBeGreaterThan(0);
  for (let index = 0; index < count; index += 1) {
    const control = controls.nth(index);
    const box = await control.boundingBox();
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

async function expectFieldLayout(bar: Locator, label: string, width: number): Promise<void> {
  const barBox = await bar.boundingBox();
  expect(barBox, `filter bar box on ${label}`).not.toBeNull();
  if (!barBox) return;

  const fields = bar.locator("[data-slot='filter-field']");
  const count = await fields.count();
  const boxes: Box[] = [];
  for (let index = 0; index < count; index += 1) {
    const box = await fields.nth(index).boundingBox();
    expect(box, `field box on ${label}`).not.toBeNull();
    if (!box) continue;
    boxes.push(box);
    expect(box.x, `field starts inside bar on ${label}`).toBeGreaterThanOrEqual(barBox.x - 1);
    expect(box.x + box.width, `field ends inside bar on ${label}`).toBeLessThanOrEqual(
      barBox.x + barBox.width + 1,
    );
  }
  for (let index = 0; index < boxes.length; index += 1) {
    for (let other = index + 1; other < boxes.length; other += 1) {
      expect(overlaps(boxes[index]!, boxes[other]!), `filter fields overlap on ${label}`).toBe(
        false,
      );
    }
  }

  if (width >= 768) {
    const searchField = bar
      .locator("[data-slot='filter-field']")
      .filter({ has: bar.page().locator('input[type="search"]') })
      .first();
    const selectField = bar
      .locator("[data-slot='filter-field']")
      .filter({ has: bar.page().locator("[data-slot='select-trigger']") })
      .first();
    if ((await searchField.count()) > 0 && (await selectField.count()) > 0) {
      const searchBox = await searchField.boundingBox();
      const selectBox = await selectField.boundingBox();
      if (searchBox && selectBox) {
        expect(searchBox.width, `search spans wider than selects on ${label}`).toBeGreaterThan(
          selectBox.width * 1.4,
        );
      }
    }
  }
}

async function expectActionFooter(bar: Locator, width: number, label: string): Promise<void> {
  const footer = bar.locator("[data-slot='index-filter-actions']");
  await expect(footer, `action footer on ${label}`).toHaveCount(1);
  const footerBox = await footer.boundingBox();
  const barBox = await bar.boundingBox();
  const fieldsBox = await bar.locator("[data-slot='index-filter-fields']").boundingBox();
  expect(footerBox, `action footer box on ${label}`).not.toBeNull();
  expect(barBox, `filter bar box on ${label}`).not.toBeNull();
  expect(fieldsBox, `filter fields box on ${label}`).not.toBeNull();
  if (!footerBox || !barBox || !fieldsBox) return;

  expect(footerBox.y, `footer sits below fields on ${label}`).toBeGreaterThanOrEqual(
    fieldsBox.y + fieldsBox.height - 1,
  );
  expect(footerBox.x, `footer starts inside bar on ${label}`).toBeGreaterThanOrEqual(barBox.x - 1);
  expect(footerBox.x + footerBox.width, `footer ends inside bar on ${label}`).toBeLessThanOrEqual(
    barBox.x + barBox.width + 1,
  );
  expect(
    await bar.locator("[data-slot='index-filter-fields'] [data-filter-action]").count(),
    `no action inside the field grid on ${label}`,
  ).toBe(0);

  const actions = footer.locator("[data-filter-action]");
  const actionCount = await actions.count();
  expect(actionCount, `footer actions on ${label}`).toBeGreaterThanOrEqual(1);

  const boxes: Box[] = [];
  const kinds: string[] = [];
  for (let index = 0; index < actionCount; index += 1) {
    const action = actions.nth(index);
    const kind = await action.getAttribute("data-filter-action");
    kinds.push(kind ?? "");
    expect((await action.innerText()).trim().length, `action text on ${label}`).toBeGreaterThan(0);
    expect(await action.locator("svg").count(), `action icon on ${label}`).toBeGreaterThanOrEqual(
      1,
    );
    const box = await action.boundingBox();
    expect(box, `action box on ${label}`).not.toBeNull();
    if (box) boxes.push(box);
  }
  expect(kinds[0], `apply is the first action on ${label}`).toBe("apply");
  if (kinds.length > 1) expect(kinds[1], `reset follows apply on ${label}`).toBe("reset");

  if (width >= 640) {
    const right = Math.max(...boxes.map((box) => box.x + box.width));
    expect(
      footerBox.x + footerBox.width - right,
      `actions align right on ${label}`,
    ).toBeLessThanOrEqual(1);
  } else {
    for (const box of boxes) {
      expect(
        Math.abs(box.width - footerBox.width),
        `actions fill the footer on ${label}`,
      ).toBeLessThanOrEqual(1);
    }
    for (let index = 1; index < boxes.length; index += 1) {
      expect(boxes[index]!.y, `actions stack vertically on ${label}`).toBeGreaterThanOrEqual(
        boxes[index - 1]!.y + boxes[index - 1]!.height - 1,
      );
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

async function expectApplyAndReset(page: Page, path: string): Promise<void> {
  const label = `${path} apply/reset`;
  const initial = new URL(page.url());
  const bar = page.locator("[data-slot='index-filter-bar']");
  const search = bar.locator('input[type="search"]').first();
  if ((await search.count()) > 0) {
    await search.fill("e2e");
  }

  const apply = bar.locator('[data-filter-action="apply"]');
  await expect(apply).toHaveCount(1);
  await Promise.all([
    page.waitForURL((url) => url.pathname === initial.pathname && url.search !== initial.search, {
      timeout: 15_000,
    }),
    apply.click(),
  ]);
  const visibleBar = page.locator("[data-slot='index-filter-bar']:visible");
  await expect(visibleBar, label).toHaveCount(1);
  await expect(visibleBar, label).toBeVisible();

  const reset = visibleBar.locator('[data-filter-action="reset"]');
  await expect(reset, label).toBeVisible();
  const href = await reset.getAttribute("href");
  expect(href, label).toBeTruthy();
  if (!href) return;
  const target = new URL(href, page.url());
  await Promise.all([
    page.waitForURL((url) => url.pathname === target.pathname && url.search === target.search, {
      timeout: 15_000,
    }),
    reset.click(),
  ]);
  await expect(visibleBar, label).toHaveCount(1);
  await expect(visibleBar, label).toBeVisible();
  await expect(page.locator("h1:visible").first(), label).toBeVisible();
}

async function auditFilterPage(
  page: Page,
  path: string,
  width: number,
  columns: number,
  label: string,
): Promise<Locator> {
  const bar = await openFilterPage(page, path);
  await expectNoHorizontalOverflow(page, label);
  await expectSingleSearchForm(bar, label);
  await expectGridColumns(bar, columns, label);
  await expectControlHeights(bar, label);
  await expectLabelsAndIds(bar, label);
  await expectFieldLayout(bar, label, width);
  await expectActionFooter(bar, width, label);
  await expectFocusVisible(bar, label);
  return bar;
}

for (const viewport of VIEWPORTS) {
  for (const theme of THEMES) {
    test.describe(`filter bar ${viewport.label} ${theme}`, () => {
      test.use({ storageState: authFile("owner") });

      test(`every filter bar stays aligned at ${viewport.label} ${theme}`, async ({ page }) => {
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
          await auditFilterPage(page, path, viewport.width, viewport.columns, label);
          await expectApplyAndReset(page, path);
        }
      });
    });
  }
}

for (const theme of THEMES) {
  test.describe(`filter bar 200% reflow ${theme}`, () => {
    test.use({ storageState: authFile("owner") });

    test(`every filter bar reflows without overflow at 200% ${theme}`, async ({ page }) => {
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
        await auditFilterPage(page, path, 640, 1, `${path} @ 200% ${theme}`);
      }
    });
  });
}

test.describe("filter checkbox label", () => {
  test.use({ storageState: authFile("owner") });

  test("clicking the checkbox label toggles the filter", async ({ page }) => {
    await page.goto("/inventory?view=katalog");
    const bar = page.locator("[data-slot='index-filter-bar']:visible");
    await expect(bar).toHaveCount(1);
    const checkbox = bar.locator("#inventory-include-inactive");
    await expect(checkbox).not.toBeChecked();
    await bar.locator('label[for="inventory-include-inactive"]').click();
    await expect(checkbox).toBeChecked();
  });
});
