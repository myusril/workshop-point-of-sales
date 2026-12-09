import { expect, test, type Page } from "@playwright/test";
import { authFile } from "./support/paths";

test.describe.configure({ timeout: 240_000 });

type IndexPage = {
  path: string;
  /** The seeded fixtures guarantee at least one table row with an action. */
  actions?: boolean;
  /** The page renders at least one shared stat grid. */
  stats?: boolean;
  /** The page uses the banner instead of PageHeader as its visible header. */
  pageHeader?: boolean;
};

const INDEX_PAGES: IndexPage[] = [
  { path: "/dashboard", pageHeader: false },
  { path: "/transactions" },
  { path: "/customers", actions: true },
  { path: "/inventory?view=katalog", actions: true },
  { path: "/inventory?view=stok", actions: true },
  { path: "/purchasing/suppliers" },
  { path: "/purchasing/purchase-orders" },
  { path: "/purchasing/payables" },
  { path: "/purchasing/aging", stats: true },
  { path: "/reports" },
  { path: "/reports/daily-sales", stats: true },
  { path: "/reports/revenue", stats: true },
  { path: "/reports/stock", stats: true },
  { path: "/reports/void-log", stats: true },
  { path: "/reports/mechanic-workload" },
  { path: "/settings/outlets", actions: true },
  { path: "/settings/staff", actions: true },
  { path: "/settings/mechanics", actions: true },
  { path: "/settings/services", actions: true },
];

const VIEWPORTS = [
  { label: "390", width: 390, height: 844 },
  { label: "768", width: 768, height: 1024 },
  { label: "1024", width: 1024, height: 768 },
  { label: "1440", width: 1440, height: 900 },
] as const;

const THEMES = ["light", "dark"] as const;

async function openPage(page: Page, path: string, pageHeader = true): Promise<void> {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("[data-slot='page-header']")).toHaveCount(pageHeader ? 1 : 0);
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(0, 0);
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

async function expectHeaderActionsAligned(page: Page, width: number): Promise<void> {
  const header = page.locator("[data-slot='page-header']");
  const title = header.locator("[data-slot='page-header-title']");
  const actions = header.locator("[data-slot='page-header-actions']");
  if ((await actions.count()) === 0) return;

  const headerBox = await header.boundingBox();
  const titleBox = await title.boundingBox();
  const actionBox = await actions.boundingBox();
  expect(headerBox).not.toBeNull();
  expect(titleBox).not.toBeNull();
  expect(actionBox).not.toBeNull();
  if (!headerBox || !titleBox || !actionBox) return;

  const h1 = await title.locator("h1").evaluate((node) => ({
    scrollWidth: node.scrollWidth,
    clientWidth: node.clientWidth,
  }));
  expect(h1.scrollWidth, "h1 text is not clipped horizontally").toBeLessThanOrEqual(
    h1.clientWidth + 1,
  );

  const overlaps = !(
    actionBox.x + actionBox.width <= titleBox.x ||
    actionBox.x >= titleBox.x + titleBox.width ||
    actionBox.y + actionBox.height <= titleBox.y ||
    actionBox.y >= titleBox.y + titleBox.height
  );
  expect(overlaps, "header actions do not overlap the title block").toBe(false);

  if (width >= 1024) {
    expect(actionBox.y - headerBox.y, "actions sit at the top of the header").toBeLessThanOrEqual(
      8,
    );
    expect(actionBox.x, "actions sit beside the title block").toBeGreaterThanOrEqual(
      titleBox.x + titleBox.width - 1,
    );
    expect(titleBox.width, "title block keeps usable width").toBeGreaterThan(
      headerBox.width * 0.35,
    );
  } else {
    expect(actionBox.y, "actions stack below the title block").toBeGreaterThanOrEqual(
      titleBox.y + titleBox.height - 1,
    );
  }
  expect(actionBox.x + actionBox.width).toBeLessThanOrEqual(headerBox.x + headerBox.width + 1);
}

async function expectStatCards(
  page: Page,
  label: string,
  required: boolean,
  width: number,
): Promise<void> {
  const grids = page.locator("[data-slot='stat-grid']:visible");
  const gridCount = await grids.count();
  if (required) expect(gridCount, `stat grid on ${label}`).toBeGreaterThan(0);

  for (let gridIndex = 0; gridIndex < gridCount; gridIndex += 1) {
    const grid = grids.nth(gridIndex);
    // Next dev can briefly expose a grid from the previous render during a
    // hot update; skip a node that is no longer attached instead of waiting
    // for the whole test timeout.
    const gridBox = await grid.boundingBox({ timeout: 2_000 }).catch(() => null);
    const cards = grid.locator("[data-slot='stat-card']");
    const cardCount = await cards.count();
    if (!gridBox || cardCount === 0) continue;

    const columns = await grid.evaluate((node) => {
      const template = getComputedStyle(node).gridTemplateColumns;
      return template.split(" ").filter(Boolean).length;
    });
    expect(columns, `stat grid columns on ${label}`).toBeGreaterThanOrEqual(1);
    expect(columns, `stat grid columns on ${label}`).toBeLessThanOrEqual(6);
    if (width < 640) {
      expect(columns, `single stat column on ${label}`).toBe(1);
    } else if (cardCount > 1) {
      expect(columns, `responsive stat columns on ${label}`).toBeGreaterThanOrEqual(2);
    }

    const boxes: { x: number; y: number; width: number; height: number }[] = [];
    for (let cardIndex = 0; cardIndex < cardCount; cardIndex += 1) {
      const box = await cards.nth(cardIndex).boundingBox();
      expect(box, `stat card box on ${label}`).not.toBeNull();
      if (!box) continue;
      boxes.push(box);
      expect(box.x, `stat card starts inside its grid on ${label}`).toBeGreaterThanOrEqual(
        gridBox.x - 1,
      );
      expect(box.x + box.width, `stat card ends inside its grid on ${label}`).toBeLessThanOrEqual(
        gridBox.x + gridBox.width + 1,
      );
    }

    const rows = new Map<number, number[]>();
    for (const box of boxes) {
      const key = Math.round(box.y);
      rows.set(key, [...(rows.get(key) ?? []), box.height]);
    }
    for (const heights of rows.values()) {
      if (heights.length < 2) continue;
      expect(
        Math.max(...heights) - Math.min(...heights),
        `equal card height within a row on ${label}`,
      ).toBeLessThanOrEqual(1);
    }

    const ordered = [...boxes].sort((a, b) => a.x - b.x || a.y - b.y);
    for (let index = 1; index < ordered.length; index += 1) {
      const previous = ordered[index - 1];
      const current = ordered[index];
      if (Math.abs(previous.y - current.y) > 1) continue;
      expect(current.x, `stat cards do not overlap on ${label}`).toBeGreaterThanOrEqual(
        previous.x + previous.width - 1,
      );
    }
  }
}

async function expectTableActions(page: Page, label: string, required: boolean): Promise<void> {
  const actions = page.locator("[data-table-action='true']");
  const count = await actions.count();
  if (required) expect(count, `table actions on ${label}`).toBeGreaterThan(0);

  for (let index = 0; index < Math.min(count, 10); index += 1) {
    const action = actions.nth(index);
    expect((await action.innerText()).trim().length, `action text on ${label}`).toBeGreaterThan(0);
    expect(await action.locator("svg").count(), `action icon on ${label}`).toBeGreaterThanOrEqual(
      1,
    );

    const style = await action.evaluate((node) => {
      const computed = getComputedStyle(node);
      return {
        background: computed.backgroundColor,
        borderWidth: computed.borderTopWidth,
        borderStyle: computed.borderTopStyle,
        boxShadow: computed.boxShadow,
      };
    });
    expect(style.background, `transparent action rest on ${label}`).toMatch(
      /^(transparent|rgba\(0, 0, 0, 0\))$/,
    );
    expect(style.borderStyle === "none" || Number.parseFloat(style.borderWidth) === 0).toBe(true);
    expect(style.boxShadow, `no action box shadow on ${label}`).toBe("none");
  }
}

for (const viewport of VIEWPORTS) {
  for (const theme of THEMES) {
    test.describe(`index layout ${viewport.label} ${theme}`, () => {
      test.use({ storageState: authFile("owner") });

      test(`all index pages keep rhythm and actions at ${viewport.label} ${theme}`, async ({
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

        await openPage(page, "/dashboard", false);
        const dark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
        expect(dark, `theme applied at ${viewport.label}`).toBe(theme === "dark");

        for (const indexPage of INDEX_PAGES) {
          await openPage(page, indexPage.path, indexPage.pageHeader !== false);
          const label = `${indexPage.path} @ ${viewport.label} ${theme}`;
          await expectNoHorizontalOverflow(page, label);
          await expectHeaderActionsAligned(page, viewport.width);
          await expectStatCards(page, label, indexPage.stats === true, viewport.width);
          await expectTableActions(page, label, indexPage.actions === true);
        }
      });
    });
  }
}
