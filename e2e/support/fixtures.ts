/** Synthetic, deterministic fixtures for the WP2 Playwright suite. */

export const E2E_PASSWORD = "E2eFixturePassphrase2026";

export const E2E_USERS = {
  owner: { email: "owner.e2e@example.com", name: "Owner E2E", isOwner: true },
  admin: { email: "admin.e2e@example.com", name: "Admin E2E", isOwner: false },
  cashier: { email: "kasir.e2e@example.com", name: "Kasir E2E", isOwner: false },
  mechanic: { email: "mekanik.e2e@example.com", name: "Mekanik E2E", isOwner: false },
} as const;

export type E2eRole = keyof typeof E2E_USERS;

export const E2E_OUTLETS = {
  jakarta: { code: "E2E-JKT", name: "01 Jakarta E2E" },
  bandung: { code: "E2E-BDG", name: "02 Bandung E2E" },
} as const;

export const E2E_CUSTOMERS = {
  jakarta: {
    name: "Pelanggan E2E Jakarta",
    phone: "0800-0000-9001",
    normalizedPhone: "080000009001",
    email: "pelanggan.e2e.jkt@example.com",
    address: "Jl. Uji Sintetis No. 1, Jakarta",
    plate: "B 9001 E2E",
    normalizedPlate: "B9001E2E",
  },
  bandung: {
    name: "Pelanggan E2E Bandung",
    phone: "0800-0000-9002",
    normalizedPhone: "080000009002",
    email: "pelanggan.e2e.bdg@example.com",
    address: "Jl. Uji Sintetis No. 2, Bandung",
    plate: "D 9002 E2E",
    normalizedPlate: "D9002E2E",
  },
} as const;

export const E2E_PARTS = {
  oil: {
    sku: "E2E-OLI-001",
    name: "Oli Mesin E2E",
    unit: "botol",
    costPrice: "65000.00",
    sellingPrice: "95000.00",
    onHand: "10.000",
    minimum: "5.000",
  },
  filter: {
    sku: "E2E-FLT-001",
    name: "Filter Udara E2E",
    unit: "pcs",
    costPrice: "35000.00",
    sellingPrice: "60000.00",
    onHand: "2.000",
    minimum: "5.000",
  },
} as const;

export const E2E_MECHANICS = {
  jakarta: "Mekanik E2E Jakarta",
  bandung: "Mekanik E2E Bandung",
} as const;

export const E2E_SERVICES = {
  oil: { name: "Ganti Oli E2E", defaultPrice: "150000.00", sortOrder: 10 },
  tuneUp: { name: "Tune Up E2E", defaultPrice: "300000.00", sortOrder: 20 },
} as const;
