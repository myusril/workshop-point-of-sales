import { PortalHost } from "@rn-primitives/portal";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { Dimensions } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ThemeProvider } from "@/src/theme/ThemeProvider";
import { SaleProvider } from "@/src/providers/SaleProvider";
import JualScreen from "@/app/(tabs)/jual";

/**
 * D4 regression (STATUS §7.44): the add-to-cart live-region copy added the
 * untaxed item price to an already-taxed cart total, so it announced
 * `Rp 250.000` while the cart bar showed `Rp 277.500`. The announcement must
 * use the same taxed `pricing.total` the cart bar renders.
 */

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
}));

jest.mock("@/src/db/repository", () => {
  const { testSettings } = jest.requireActual("./helpers/fixtures");
  const product = {
    itemType: "PRODUCT" as const,
    id: "22222222-2222-4222-8222-222222222222",
    outletId: "11111111-1111-4111-8111-111111111111",
    name: "Kampas rem depan",
    code: "BRK-001",
    price: "250000",
    unit: "pcs",
    stockOnHand: 20,
    lowStockThreshold: 5,
    isLowStock: false,
    isActive: true,
    durationMinutes: null,
    updatedAt: "2026-12-01T08:00:00.000Z",
  };
  return {
    listCatalog: jest.fn(async () => [product]),
    getOutletSettings: jest.fn(async ({ outletId }: { outletId: string }) =>
      testSettings({ outletId }),
    ),
  };
});

jest.mock("@/src/providers/AuthProvider", () => {
  const { testSession, TEST_OUTLET_ID } = jest.requireActual("./helpers/fixtures");
  return {
    useAuth: () => ({
      session: testSession(),
      activeOutletId: TEST_OUTLET_ID,
      outletUnavailable: false,
    }),
  };
});

jest.mock("@/src/providers/SyncProvider", () => ({
  useSync: () => ({
    online: true,
    conflicts: 0,
    failed: 0,
    pendingTotal: 0,
    foreignPending: 0,
    preservedPending: 0,
    syncing: false,
    cacheAt: "2026-12-01T09:00:00.000Z",
    cacheFresh: true,
    cacheLoading: false,
    cacheError: null,
    refreshCache: jest.fn(async () => undefined),
    lastSummary: null,
    reload: jest.fn(async () => undefined),
    runNow: jest.fn(async () => null),
  }),
}));

jest.mock("@/src/providers/runtime", () => {
  const runtime = { db: {} };
  return { getRuntime: () => runtime };
});

function wrap(children: ReactNode) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 360, height: 820 },
        insets: { top: 24, left: 0, right: 0, bottom: 0 },
      }}
    >
      <ThemeProvider mode="light">
        <SaleProvider>{children}</SaleProvider>
        <PortalHost />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

beforeAll(() => {
  Dimensions.set({
    window: { width: 360, height: 820, scale: 3, fontScale: 1 },
    screen: { width: 360, height: 820, scale: 3, fontScale: 1 },
  });
});

describe("add-to-cart announcement (D4)", () => {
  it("announces the taxed total that the cart bar shows", async () => {
    await render(wrap(<JualScreen />));

    const tile = await screen.findByLabelText(/Tambah Kampas rem depan/);
    await fireEvent.press(tile);

    await waitFor(() =>
      expect(
        screen.getByText("Kampas rem depan ditambahkan. Total Rp 277.500."),
      ).toBeOnTheScreen(),
    );
    expect(
      screen.getByLabelText(/Keranjang, 1 item, total Rp 277\.500/),
    ).toBeOnTheScreen();
  });

  it("clears the announcement when the cart is emptied", async () => {
    await render(wrap(<JualScreen />));

    const tile = await screen.findByLabelText(/Tambah Kampas rem depan/);
    await fireEvent.press(tile);
    await waitFor(() =>
      expect(
        screen.getByText("Kampas rem depan ditambahkan. Total Rp 277.500."),
      ).toBeOnTheScreen(),
    );

    await fireEvent.press(screen.getByLabelText(/Keranjang, 1 item/));
    await fireEvent.press(await screen.findByText("Hapus"));

    await waitFor(() => expect(screen.queryByText(/ditambahkan\. Total/)).toBeNull());
  });
});
