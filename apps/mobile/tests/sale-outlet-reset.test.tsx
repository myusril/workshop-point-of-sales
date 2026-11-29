import { useState } from "react";
import { Pressable, Text } from "react-native";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

import type { StoredSession } from "@/src/auth/session-store";
import type { SqlDatabase } from "@/src/db/executor";
import { migrate, type CachedCatalogItem } from "@/src/db/repository";
import { SaleProvider, useSale } from "@/src/providers/SaleProvider";
import { createNodeSqlDatabase } from "./helpers/node-sqlite";
import { TEST_OUTLET_ID, testSession } from "./helpers/fixtures";

/**
 * P5 — a switch must not carry the previous outlet's cart, customer, vehicle,
 * or policy into the new label, and an unavailable outlet cannot check out.
 */

const OUTLET_B = "44444444-4444-4444-8444-444444444444";

const mockAuth: { session: StoredSession; activeOutletId: string | null } = {
  session: testSession({
    outlets: [
      { id: TEST_OUTLET_ID, name: "Outlet A", isActive: true },
      { id: OUTLET_B, name: "Outlet B", isActive: true },
    ],
  }),
  activeOutletId: TEST_OUTLET_ID,
};

jest.mock("@/src/providers/AuthProvider", () => ({
  useAuth: () => mockAuth,
}));

const mockSync = {
  online: false,
  lastSummary: null as unknown,
  reload: jest.fn(async () => undefined),
  runNow: jest.fn(async () => null),
};

jest.mock("@/src/providers/SyncProvider", () => ({
  useSync: () => mockSync,
}));

const mockRuntime: { db?: SqlDatabase } = {};

jest.mock("@/src/providers/runtime", () => ({
  getRuntime: () => mockRuntime,
}));

const product: CachedCatalogItem = {
  itemType: "PRODUCT",
  id: "22222222-2222-4222-8222-222222222222",
  outletId: TEST_OUTLET_ID,
  name: "Kampas rem depan",
  code: "BRK-001",
  price: "250000",
  unit: "pcs",
  stockOnHand: 10,
  lowStockThreshold: 5,
  isLowStock: false,
  isActive: true,
  durationMinutes: null,
  updatedAt: "2026-11-27T02:00:00.000Z",
};

function Probe() {
  const sale = useSale();
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  return (
    <>
      <Text testID="lines">{String(sale.cart.lines.length)}</Text>
      <Text testID="customer">{sale.customer?.name ?? "none"}</Text>
      <Text testID="error">{checkoutError ?? ""}</Text>
      <Pressable
        testID="add"
        onPress={() => sale.addItem(product)}
        accessibilityRole="button"
        accessibilityLabel="Tambah produk"
      >
        <Text>Tambah</Text>
      </Pressable>
      <Pressable
        testID="checkout"
        onPress={() => {
          void sale.checkout([]).catch((error: unknown) => {
            setCheckoutError(error instanceof Error ? error.message : String(error));
          });
        }}
        accessibilityRole="button"
        accessibilityLabel="Bayar"
      >
        <Text>Bayar</Text>
      </Pressable>
    </>
  );
}

beforeEach(async () => {
  mockRuntime.db = createNodeSqlDatabase();
  await migrate(mockRuntime.db);
  mockAuth.activeOutletId = TEST_OUTLET_ID;
  mockAuth.session = testSession({
    outlets: [
      { id: TEST_OUTLET_ID, name: "Outlet A", isActive: true },
      { id: OUTLET_B, name: "Outlet B", isActive: true },
    ],
  });
});

afterEach(async () => {
  await mockRuntime.db?.close();
});

describe("sale state across outlet changes", () => {
  it("empties the cart when the active outlet changes to another outlet", async () => {
    const view = await render(
      <SaleProvider>
        <Probe />
      </SaleProvider>,
    );
    fireEvent.press(screen.getByTestId("add"));
    await waitFor(() => expect(screen.getByTestId("lines").props.children).toBe("1"));

    mockAuth.activeOutletId = OUTLET_B;
    mockAuth.session = { ...mockAuth.session, activeOutletId: OUTLET_B };
    view.rerender(
      <SaleProvider>
        <Probe />
      </SaleProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("lines").props.children).toBe("0"));
    expect(screen.getByTestId("customer").props.children).toBe("none");
  });

  it("refuses checkout while the active outlet is unavailable", async () => {
    mockAuth.activeOutletId = null;
    await render(
      <SaleProvider>
        <Probe />
      </SaleProvider>,
    );
    fireEvent.press(screen.getByTestId("checkout"));

    await waitFor(() =>
      expect(screen.getByTestId("error").props.children).toContain("Outlet aktif tidak tersedia"),
    );
  });
});
