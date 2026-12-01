import { render, screen } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ThemeProvider } from "@/src/theme/ThemeProvider";
import type { CachedCatalogItem } from "@/src/db/repository";
import BerandaScreen from "@/app/(tabs)/index";

/**
 * D3 regression (STATUS §7.44): the summary KPI used `queueCount` alone while
 * the `Perlu tindakan` section also rendered conflicts and low stock, so the
 * screen could show `Perlu tindakan 0` above a rendered action row. The KPI
 * must count exactly the rows the section renders; the approved Beranda order
 * (summary, actions, menu) must not change.
 */

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
}));

const mockSync = {
  online: true,
  syncing: false,
  queue: [] as unknown[],
  pendingTotal: 0,
  foreignPending: 0,
  preservedPending: 0,
  conflicts: 0,
  failed: 0,
  cacheAt: "2026-12-01T09:00:00.000Z",
  refreshCache: jest.fn(async () => undefined),
};

jest.mock("@/src/providers/SyncProvider", () => ({ useSync: () => mockSync }));

jest.mock("@/src/providers/AuthProvider", () => {
  const { testSession } = jest.requireActual("./helpers/fixtures");
  return {
    useAuth: () => ({
      session: testSession({
        user: {
          id: "user-owner",
          name: "Sari",
          email: "sari@example.com",
          username: "sari",
          phone: "+6281200000000",
          role: "OWNER",
        },
      }),
      activeOutletId: "11111111-1111-4111-8111-111111111111",
      outletUnavailable: false,
    }),
  };
});

jest.mock("@/src/providers/runtime", () => {
  const runtime = { db: {} };
  return { getRuntime: () => runtime };
});

const mockLowStockProduct: CachedCatalogItem = {
  itemType: "PRODUCT",
  id: "22222222-2222-4222-8222-222222222222",
  outletId: "11111111-1111-4111-8111-111111111111",
  name: "Kampas rem depan",
  code: "BRK-001",
  price: "250000",
  unit: "pcs",
  stockOnHand: 2,
  lowStockThreshold: 5,
  isLowStock: true,
  isActive: true,
  durationMinutes: null,
  updatedAt: "2026-12-01T08:00:00.000Z",
};

jest.mock("@/src/db/repository", () => ({
  listCachedOrders: jest.fn(async () => []),
  listCatalog: jest.fn(async () => [mockLowStockProduct]),
}));

function wrap(children: ReactNode) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 360, height: 820 },
        insets: { top: 24, left: 0, right: 0, bottom: 0 },
      }}
    >
      <ThemeProvider mode="light">{children}</ThemeProvider>
    </SafeAreaProvider>
  );
}

beforeEach(() => {
  mockSync.pendingTotal = 0;
  mockSync.foreignPending = 0;
  mockSync.conflicts = 0;
});

describe("Beranda action KPI (D3)", () => {
  it("counts a rendered low-stock action when the queue is empty", async () => {
    await render(wrap(<BerandaScreen />));

    expect(await screen.findByLabelText(/Stok menipis/)).toBeOnTheScreen();
    expect(screen.getByLabelText("Perlu tindakan: 1")).toBeOnTheScreen();
    expect(screen.queryByLabelText("Perlu tindakan: 0")).toBeNull();
  });

  it("counts conflicts, pending sync, and low stock as three action rows", async () => {
    mockSync.conflicts = 1;
    mockSync.pendingTotal = 2;

    await render(wrap(<BerandaScreen />));

    expect(await screen.findByLabelText(/Transaksi perlu tinjauan/)).toBeOnTheScreen();
    expect(screen.getByLabelText(/Menunggu sinkron/)).toBeOnTheScreen();
    expect(screen.getByLabelText(/Stok menipis/)).toBeOnTheScreen();
    expect(screen.getByLabelText("Perlu tindakan: 3")).toBeOnTheScreen();
  });
});
