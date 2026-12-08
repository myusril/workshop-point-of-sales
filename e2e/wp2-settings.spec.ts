import { expect, test } from "@playwright/test";
import { authFile } from "./support/paths";
import { optionNames } from "./support/ui-library";
import { E2E_CUSTOMERS, E2E_USERS } from "./support/fixtures";

test.describe("WP2 settings — owner", () => {
  test.use({ storageState: authFile("owner") });

  test("owner creates an outlet and can grant Admin", async ({ page }) => {
    await page.goto("/settings/outlets");

    const suffix = String(Date.now()).slice(-6);
    const code = `E2E-${suffix}`;
    const name = `Outlet Uji ${suffix}`;

    await page.getByRole("button", { name: "Outlet baru" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Kode outlet").fill(code);
    await dialog.getByLabel("Nama outlet").fill(name);
    await dialog.getByRole("button", { name: "Simpan outlet" }).click();

    await expect(page).toHaveURL(/\/settings\/outlets\?notice=created/, { timeout: 15_000 });
    await expect(page.getByText("Outlet berhasil ditambahkan.")).toBeVisible();
    await expect(page.getByRole("cell", { name })).toBeVisible();

    await page.goto("/settings/staff");
    await page.getByRole("button", { name: "Tambah staf" }).click();
    const staffDialog = page.getByRole("dialog");
    await expect(staffDialog).toBeVisible();
    const options = await optionNames(page, "Peran", staffDialog.getByLabel("Peran"));
    expect(options).toEqual(["Admin", "Kasir", "Mekanik"]);
    await staffDialog.getByRole("button", { name: "Batal" }).click();
  });
});

test.describe("WP2 settings — admin", () => {
  test.use({ storageState: authFile("admin") });

  test("outlet settings are read-only and Admin role cannot be granted", async ({ page }) => {
    await page.goto("/settings/outlets");

    await expect(page.getByText("Pengaturan outlet hanya-baca")).toBeVisible();
    await expect(
      page.getByText(
        "Hanya Owner yang dapat mengubah nama, pajak, dan header/footer struk outlet.",
      ),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Outlet baru" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Simpan perubahan" })).toHaveCount(0);

    await page.goto("/settings/staff");
    await expect(
      page.getByText("Anda tidak dapat mengubah keanggotaan Anda sendiri."),
    ).toBeVisible();
    await page.getByRole("button", { name: "Tambah staf" }).click();
    const dialog = page.getByRole("dialog");
    const options = await optionNames(page, "Peran", dialog.getByLabel("Peran"));
    expect(options).toEqual(["Kasir", "Mekanik"]);
    await dialog.getByRole("button", { name: "Batal" }).click();
  });
});

test.describe("WP2 settings — cashier", () => {
  test.use({ storageState: authFile("cashier") });

  test("cashier cannot reach settings or mutate inventory", async ({ page }) => {
    const nav = page.getByRole("navigation", { name: "Navigasi utama" });
    await page.goto("/dashboard");
    await expect(nav.getByRole("link", { name: "Persediaan" })).toBeVisible();
    await expect(nav.getByText("Pengaturan")).toHaveCount(0);

    await page.goto("/settings/outlets");
    await expect(page.getByRole("heading", { name: "Akses ditolak", level: 1 })).toBeVisible();

    await page.goto("/inventory");
    await expect(page.getByRole("heading", { name: "Persediaan", level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: "Suku cadang baru" })).toHaveCount(0);
    await expect(page.getByText("Rp 95.000")).toBeVisible();

    await page.goto("/inventory?view=stok");
    await expect(page.getByRole("button", { name: "Sesuaikan" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Riwayat" }).first()).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dashboard");
    await page.getByRole("button", { name: "Buka atau tutup navigasi" }).click();
    const mobileNav = page.getByRole("navigation", { name: "Navigasi utama" });
    await expect(mobileNav.getByRole("link", { name: "Persediaan" })).toBeVisible();
    await expect(mobileNav.getByText("Pengaturan")).toHaveCount(0);
  });
});

test.describe("WP2 settings — mechanic", () => {
  test.use({ storageState: authFile("mechanic") });

  test("mechanic gets restricted customers and no inventory/settings", async ({ page }) => {
    const nav = page.getByRole("navigation", { name: "Navigasi utama" });
    await page.goto("/dashboard");
    await expect(nav.getByRole("link", { name: "Pelanggan" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Persediaan" })).toHaveCount(0);
    await expect(nav.getByText("Pengaturan")).toHaveCount(0);

    await page.goto("/inventory");
    await expect(page.getByRole("heading", { name: "Akses ditolak", level: 1 })).toBeVisible();
    await page.goto("/import");
    await expect(page.getByRole("heading", { name: "Akses ditolak", level: 1 })).toBeVisible();

    await page.goto("/customers");
    await expect(page.getByRole("heading", { name: "Pelanggan", level: 1 })).toBeVisible();
    await expect(page.getByPlaceholder("Nama pelanggan")).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "Telepon" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Pelanggan baru" })).toHaveCount(0);

    await page.getByRole("link", { name: E2E_CUSTOMERS.bandung.name }).click();
    await expect(
      page.getByRole("heading", { name: E2E_CUSTOMERS.bandung.name, level: 1 }),
    ).toBeVisible();
    await expect(page.getByText("Data kontak disembunyikan untuk peran Mekanik.")).toBeVisible();
    await expect(page.getByText(E2E_CUSTOMERS.bandung.phone)).toHaveCount(0);
    await expect(page.getByText(E2E_CUSTOMERS.bandung.normalizedPlate)).toBeVisible();
    await expect(page.getByRole("button", { name: "Ubah pelanggan" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Tambah kendaraan" })).toHaveCount(0);
    await expect(page.getByText(E2E_USERS.mechanic.name)).toBeVisible();
  });
});
