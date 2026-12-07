import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Shared helpers for Radix primitives. A Radix Select trigger is a combobox,
 * not a native <select>, so `.selectOption()` cannot be used.
 *
 * `scope` is an optional trigger locator when the label is ambiguous (for
 * example repeated "Suku cadang" selects). Defaults to the first labelled
 * control on the page.
 */
function triggerFor(page: Page, label: string, scope?: Locator): Locator {
  return scope ?? page.getByLabel(label).first();
}

async function openListbox(page: Page, label: string, scope?: Locator): Promise<Locator> {
  await triggerFor(page, label, scope).click();
  const listbox = page.getByRole("listbox").last();
  await expect(listbox).toBeVisible();
  return listbox;
}

export async function chooseOption(
  page: Page,
  label: string,
  optionName: string,
  scope?: Locator,
): Promise<void> {
  const listbox = await openListbox(page, label, scope);
  await listbox.getByRole("option", { name: optionName, exact: true }).click();
  await expect(listbox).toBeHidden();
}

export async function optionNames(page: Page, label: string, scope?: Locator): Promise<string[]> {
  const listbox = await openListbox(page, label, scope);
  const names = await listbox.getByRole("option").allTextContents();
  await page.keyboard.press("Escape");
  await expect(listbox).toBeHidden();
  return names;
}

export async function openDialog(page: Page, name?: string): Promise<Locator> {
  const dialog = page.getByRole("dialog", name ? { name } : undefined);
  await expect(dialog).toBeVisible();
  return dialog;
}

export async function expectAlertDialog(page: Page): Promise<Locator> {
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  return dialog;
}

export async function toggleTheme(page: Page): Promise<void> {
  const menuButton = page.getByRole("button", { name: "Menu pengguna" });
  let openedNavigation = false;
  if (!(await menuButton.isVisible())) {
    await page.getByRole("button", { name: "Buka atau tutup navigasi" }).click();
    await expect(menuButton).toBeVisible();
    openedNavigation = true;
  }
  await menuButton.click();
  await page.getByRole("menuitem", { name: "Ganti tema terang atau gelap" }).click();
  await page.getByRole("menu").waitFor({ state: "detached" });
  if (openedNavigation) {
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "detached" });
  }
}
