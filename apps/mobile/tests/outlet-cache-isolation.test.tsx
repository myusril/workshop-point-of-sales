import { useEffect, type ComponentProps } from "react";
import { Text } from "react-native";
import { render, screen, waitFor, act } from "@testing-library/react-native";

import { NetworkError } from "@/src/api/client";
import { createMemorySecretStore } from "@/src/auth/secret-store";
import {
  createSessionStore,
  type SessionStore,
  type StoredSession,
} from "@/src/auth/session-store";
import type { SqlDatabase } from "@/src/db/executor";
import {
  cacheOrders,
  clearOutletScopedCaches,
  getOutletSettings,
  listCatalog,
  listCustomers,
  listVehicles,
  markCacheRefreshed,
  migrate,
  purgeLocalData,
  replaceCatalog,
  replaceCustomers,
  replaceVehicles,
  saveOutletSettings,
  saveVehicleHistory,
  type CachedCatalogItem,
} from "@/src/db/repository";
import { OUTLET_SCOPED_CACHE_TABLES } from "@/src/db/schema";
import { OutletSwitcher } from "@/src/components/OutletSwitcher";
import { ThemeProvider } from "@/src/theme/ThemeProvider";
import {
  AuthProvider,
  QueueNotEmptyError,
  useAuth,
  type AuthContextValue,
} from "@/src/providers/AuthProvider";
import { clearReceiptFiles } from "@/src/printing/receipt-files";
import { createNodeSqlDatabase } from "./helpers/node-sqlite";
import { testSettings, testSession } from "./helpers/fixtures";

/**
 * P5 — outlet switching must leave no previous-outlet read row on disk while
 * preserving the per-outlet outbox and paid-but-unsynced local orders.
 */

const OUTLET_A = "11111111-1111-4111-8111-111111111111";
const OUTLET_B = "44444444-4444-4444-8444-444444444444";
const CACHED_AT = "2026-11-27T02:00:00.000Z";
const LONG_NAME =
  "Bengkel Jaya Motor Cabang Raya Serpong Sektor Sembilan Blok C Nomor Dua Belas";

jest.mock("expo-crypto", () => {
  const nodeCrypto = jest.requireActual<typeof import("node:crypto")>("node:crypto");
  return {
    CryptoDigestAlgorithm: { SHA256: "SHA-256" },
    getRandomBytes: (count: number) => new Uint8Array(nodeCrypto.randomBytes(count)),
    digestStringAsync: async (_algorithm: string, data: string) =>
      nodeCrypto.createHash("sha256").update(data, "utf8").digest("hex"),
  };
});

jest.mock("@/src/printing/receipt-files", () => ({ clearReceiptFiles: jest.fn() }));

interface MockRuntime {
  db: SqlDatabase;
  sessionStore: SessionStore;
  endpoints: {
    session: jest.Mock;
    switchOutlet: jest.Mock;
    logout: jest.Mock;
    login: jest.Mock;
  };
  token: { current: string | null };
  cacheGeneration: { current: number };
  events: { onUnauthorised?: () => void | Promise<void> };
  refresher: { refreshAll: jest.Mock };
}

let mockRuntime: MockRuntime;

jest.mock("@/src/providers/runtime", () => ({
  getRuntime: () => mockRuntime,
}));

function sessionPayload(activeOutletId: string | null, outlets = [OUTLET_A, OUTLET_B]) {
  return {
    user: {
      id: "user-cashier",
      name: "Dewi",
      email: "dewi@example.com",
      username: "dewi",
      phone: "+6281200000000",
      role: "CASHIER" as const,
    },
    session: {
      activeOutletId,
      outletIds: outlets,
      idleTimeoutMinutes: 30,
      expiresAt: "2026-11-27T10:00:00.000Z",
    },
    outlets: outlets.map((id, index) => ({
      id,
      name: index === 0 ? "Outlet A" : LONG_NAME,
      isActive: true,
    })),
    allowedActions: ["create_sale", "record_payment"],
  };
}

function storedSession(activeOutletId: string): StoredSession {
  return testSession({
    sessionExpiresAt: new Date(Date.now() + 60 * 60_000).toISOString(),
    activeOutletId,
    outlets: [
      { id: OUTLET_A, name: "Outlet A", isActive: true },
      { id: OUTLET_B, name: LONG_NAME, isActive: true },
    ],
  });
}

function catalogItem(id: string, outletId: string, name: string): CachedCatalogItem {
  return {
    itemType: "PRODUCT",
    id,
    outletId,
    name,
    code: `CODE-${id}`,
    price: "250000",
    unit: "pcs",
    stockOnHand: 10,
    lowStockThreshold: 2,
    isLowStock: false,
    isActive: true,
    durationMinutes: null,
    updatedAt: CACHED_AT,
  };
}

async function seedOutletCache(db: SqlDatabase, outletId: string): Promise<void> {
  await replaceCatalog(db, outletId, [catalogItem(`cat-${outletId}`, outletId, `Katalog ${outletId}`)], CACHED_AT);
  await replaceCustomers(db, outletId, [
    { id: `cus-${outletId}`, name: `Pelanggan ${outletId}`, phoneMasked: "+62812****0000", vehicleCount: 1, updatedAt: CACHED_AT },
  ], CACHED_AT);
  await replaceVehicles(db, outletId, [
    {
      id: `veh-${outletId}`,
      plate: "B1234XYZ",
      brand: "Honda",
      model: "BeAT",
      customerId: `cus-${outletId}`,
      customerName: `Pelanggan ${outletId}`,
      updatedAt: CACHED_AT,
    },
  ], CACHED_AT);
  await saveVehicleHistory(db, outletId, `veh-${outletId}`, { vehicle: { id: `veh-${outletId}` } }, CACHED_AT);
  await cacheOrders(db, outletId, [{ id: `ord-${outletId}`, payload: { id: `ord-${outletId}` } }], CACHED_AT);
  await saveOutletSettings(db, testSettings({ outletId }));
  await markCacheRefreshed(db, "catalog", outletId, CACHED_AT);
}

async function seedSale(db: SqlDatabase, outletId: string, clientKey: string, state: string): Promise<void> {
  await db.run(
    `INSERT INTO local_orders
      (client_key, outlet_id, payload, receipt, display, device_recorded_at, print_count, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
    [clientKey, outletId, "{}", "{}", "{}", CACHED_AT, CACHED_AT],
  );
  await db.run(
    "INSERT INTO outbox (client_key, state, updated_at) VALUES (?, ?, ?)",
    [clientKey, state, CACHED_AT],
  );
}

async function tableCount(db: SqlDatabase, table: string): Promise<number> {
  const rows = await db.all<{ count: number }>(`SELECT COUNT(*) AS count FROM ${table}`);
  return rows[0]?.count ?? 0;
}

async function scopedCounts(db: SqlDatabase): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const table of OUTLET_SCOPED_CACHE_TABLES) {
    counts[table] = await tableCount(db, table);
  }
  return counts;
}

const auth: { current: AuthContextValue | null } = { current: null };

function Probe() {
  const value = useAuth();
  useEffect(() => {
    auth.current = value;
  }, [value]);
  return <Text testID="status">{value.status}</Text>;
}

async function mountProvider(): Promise<void> {
  await render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );
  await waitFor(() => expect(auth.current?.status).toBe("signedIn"));
}

async function mountWithSession(session: StoredSession): Promise<void> {
  const store = mockRuntime.sessionStore;
  await store.setToken("device-token-value");
  await store.save(session);
  await mountProvider();
}

beforeEach(async () => {
  jest.clearAllMocks();
  const db = createNodeSqlDatabase();
  await migrate(db);
  const sessionStore = createSessionStore(createMemorySecretStore());
  mockRuntime = {
    db,
    sessionStore,
    endpoints: {
      session: jest.fn(async () => sessionPayload(OUTLET_A)),
      switchOutlet: jest.fn(async (outletId: string) => sessionPayload(outletId)),
      logout: jest.fn(async () => undefined),
      login: jest.fn(),
    },
    token: { current: null },
    cacheGeneration: { current: 0 },
    events: {},
    refresher: { refreshAll: jest.fn(async () => ({ catalog: 0, customers: 0, vehicles: 0, orders: 0, refreshedAt: CACHED_AT })) },
  };
  auth.current = null;
});

afterEach(async () => {
  await mockRuntime.db.close();
});

describe("outlet-scoped cache helper", () => {
  it("clears all seven read caches and keeps outbox plus local orders", async () => {
    const db = mockRuntime.db;
    await seedOutletCache(db, OUTLET_A);
    await seedOutletCache(db, OUTLET_B);
    await seedSale(db, OUTLET_A, "sale-a-000001", "APPLIED");
    await seedSale(db, OUTLET_B, "sale-b-000001", "QUEUED");

    const before = await scopedCounts(db);
    for (const table of OUTLET_SCOPED_CACHE_TABLES) {
      expect(before[table]).toBeGreaterThan(0);
    }

    await clearOutletScopedCaches(db);

    expect(await scopedCounts(db)).toEqual({
      cached_catalog: 0,
      cached_customers: 0,
      cached_vehicles: 0,
      cached_vehicle_history: 0,
      cached_orders: 0,
      outlet_settings: 0,
      cache_state: 0,
    });
    expect(await tableCount(db, "local_orders")).toBe(2);
    expect(await tableCount(db, "outbox")).toBe(2);
  });

  it("purges the catalog cache on the destructive sign-out wipe", async () => {
    const db = mockRuntime.db;
    await seedOutletCache(db, OUTLET_A);
    await seedSale(db, OUTLET_A, "sale-a-000001", "QUEUED");

    await purgeLocalData(db);

    for (const table of OUTLET_SCOPED_CACHE_TABLES) {
      expect(await tableCount(db, table)).toBe(0);
    }
    expect(await tableCount(db, "local_orders")).toBe(0);
    expect(await tableCount(db, "outbox")).toBe(0);
  });
});

describe("AuthProvider outlet switch", () => {
  it("purges every read cache on success and preserves the per-outlet queue", async () => {
    const db = mockRuntime.db;
    await mountWithSession(storedSession(OUTLET_A));
    await seedOutletCache(db, OUTLET_A);
    await seedOutletCache(db, OUTLET_B);
    await seedSale(db, OUTLET_A, "sale-a-000001", "APPLIED");
    await seedSale(db, OUTLET_B, "sale-b-000001", "QUEUED");
    const generationBefore = mockRuntime.cacheGeneration.current;

    let result: { outletId: string | null } | null = null;
    await act(async () => {
      result = await auth.current!.switchOutlet(OUTLET_B);
    });

    expect(result).toEqual({ outletId: OUTLET_B });
    expect(mockRuntime.endpoints.switchOutlet).toHaveBeenCalledWith(OUTLET_B);
    expect(mockRuntime.cacheGeneration.current).toBe(generationBefore + 1);
    expect(clearReceiptFiles).toHaveBeenCalled();
    expect(auth.current!.activeOutletId).toBe(OUTLET_B);
    expect(auth.current!.outletUnavailable).toBe(false);
    expect((await mockRuntime.sessionStore.load())?.activeOutletId).toBe(OUTLET_B);
    expect(await scopedCounts(db)).toEqual({
      cached_catalog: 0,
      cached_customers: 0,
      cached_vehicles: 0,
      cached_vehicle_history: 0,
      cached_orders: 0,
      outlet_settings: 0,
      cache_state: 0,
    });
    // Paid-but-unsynced sales survive the switch for both outlets.
    expect(await tableCount(db, "local_orders")).toBe(2);
    expect(await tableCount(db, "outbox")).toBe(2);
    expect(await listCustomers(db, OUTLET_A)).toEqual([]);
    expect(await listCatalog(db, OUTLET_A)).toEqual([]);
    expect(await listVehicles(db, OUTLET_A)).toEqual([]);
    expect((await getOutletSettings(db, OUTLET_A, CACHED_AT)).source).toBe("DEFAULT");
  });

  it("blocks the switch while the current outlet has pending sales and changes nothing", async () => {
    const db = mockRuntime.db;
    await mountWithSession(storedSession(OUTLET_A));
    await seedOutletCache(db, OUTLET_A);
    await seedSale(db, OUTLET_A, "sale-a-000001", "QUEUED");

    await expect(auth.current!.switchOutlet(OUTLET_B)).rejects.toBeInstanceOf(QueueNotEmptyError);
    await expect(auth.current!.switchOutlet(OUTLET_B)).rejects.toMatchObject({ pending: 1 });

    expect(mockRuntime.endpoints.switchOutlet).not.toHaveBeenCalled();
    expect(auth.current!.activeOutletId).toBe(OUTLET_A);
    expect((await mockRuntime.sessionStore.load())?.activeOutletId).toBe(OUTLET_A);
    expect(await tableCount(db, "cached_customers")).toBe(1);
    expect(await tableCount(db, "local_orders")).toBe(1);
  });

  it("refuses an offline switch without changing the selection or cache", async () => {
    const db = mockRuntime.db;
    await mountWithSession(storedSession(OUTLET_A));
    await seedOutletCache(db, OUTLET_A);
    mockRuntime.endpoints.switchOutlet.mockRejectedValueOnce(new NetworkError());

    await expect(auth.current!.switchOutlet(OUTLET_B)).rejects.toBeInstanceOf(NetworkError);

    expect(auth.current!.activeOutletId).toBe(OUTLET_A);
    expect((await mockRuntime.sessionStore.load())?.activeOutletId).toBe(OUTLET_A);
    expect(await tableCount(db, "cached_customers")).toBe(1);
    expect(mockRuntime.cacheGeneration.current).toBe(0);
  });

  it("fails closed when the new session cannot be stored after the server pin moved", async () => {
    const db = mockRuntime.db;
    await mountWithSession(storedSession(OUTLET_A));
    await seedOutletCache(db, OUTLET_A);
    await seedSale(db, OUTLET_A, "sale-a-000001", "APPLIED");
    const originalSave = mockRuntime.sessionStore.save.bind(mockRuntime.sessionStore);
    mockRuntime.sessionStore.save = async () => {
      throw new Error("disk penuh");
    };

    await act(async () => {
      await expect(auth.current!.switchOutlet(OUTLET_B)).rejects.toThrow(/Masuk kembali/);
    });

    // Continuing on outlet A would mix the old label with the server's new pin.
    // Caches are gone, the session is signed out, and the paid queue survives.
    await waitFor(() => expect(auth.current?.status).toBe("signedOut"));
    expect(auth.current!.session).toBeNull();
    expect(mockRuntime.token.current).toBeNull();
    expect(await mockRuntime.sessionStore.load()).toBeNull();
    expect(await tableCount(db, "cached_customers")).toBe(0);
    expect(await tableCount(db, "local_orders")).toBe(1);
    expect(await tableCount(db, "outbox")).toBe(1);
    mockRuntime.sessionStore.save = originalSave;
  });

  it("never stores the new session when the cache purge fails", async () => {
    const db = mockRuntime.db;
    await mountWithSession(storedSession(OUTLET_A));
    await seedOutletCache(db, OUTLET_A);
    const originalTransaction = db.transaction.bind(db);
    db.transaction = async () => {
      throw new Error("sqlite sibuk");
    };

    await act(async () => {
      await expect(auth.current!.switchOutlet(OUTLET_B)).rejects.toThrow(/Masuk kembali/);
    });

    await waitFor(() => expect(auth.current?.status).toBe("signedOut"));
    expect(await mockRuntime.sessionStore.load()).toBeNull();
    // The purge transaction rolled back, and the sign-out fail-closed preserved
    // the readable cache only until the next explicit wipe; no session was saved.
    expect(await tableCount(db, "cached_customers")).toBe(1);
    db.transaction = originalTransaction;

    // The next sign-in always drops the stale read cache, even with no stored
    // session left to compare against.
    mockRuntime.endpoints.login = jest.fn(async () => ({
      ...sessionPayload(OUTLET_A),
      token: "new-device-token",
      tokenExpiresAt: null,
    }));
    await act(async () => {
      await auth.current!.signIn("owner@example.com", "unused-password");
    });
    expect(await tableCount(db, "cached_customers")).toBe(0);
  });

  it("signs out instead of silently keeping the old pin when the server pins none", async () => {
    await mountWithSession(storedSession(OUTLET_A));
    mockRuntime.endpoints.switchOutlet.mockResolvedValueOnce(sessionPayload(null, [OUTLET_B]));

    await act(async () => {
      await expect(auth.current!.switchOutlet(OUTLET_B)).rejects.toThrow(/tidak aktif/);
    });

    await waitFor(() => expect(auth.current?.status).toBe("signedOut"));
    expect(auth.current!.session).toBeNull();
    expect(await mockRuntime.sessionStore.load()).toBeNull();
  });

  it("shows an unavailable outlet, purges the previous cache, and keeps the queue", async () => {
    const db = mockRuntime.db;
    await seedOutletCache(db, OUTLET_A);
    await seedSale(db, OUTLET_A, "sale-a-000001", "QUEUED");
    mockRuntime.endpoints.session.mockResolvedValueOnce(sessionPayload(null, [OUTLET_B]));
    await mountWithSession(storedSession(OUTLET_A));

    await waitFor(() => expect(auth.current?.outletUnavailable).toBe(true));
    expect(auth.current!.activeOutletId).toBeNull();
    await waitFor(async () => expect(await tableCount(db, "cached_customers")).toBe(0));
    expect(await tableCount(db, "cached_catalog")).toBe(0);
    expect(await tableCount(db, "outlet_settings")).toBe(0);
    expect(await tableCount(db, "local_orders")).toBe(1);
    expect(await tableCount(db, "outbox")).toBe(1);
  });
});

describe("OutletSwitcher", () => {
  function renderSwitcher(
    props: Partial<ComponentProps<typeof OutletSwitcher>> = {},
  ) {
    return render(
      <ThemeProvider>
        <OutletSwitcher
          outlets={[
            { id: OUTLET_A, name: "Outlet A", isActive: true },
            { id: OUTLET_B, name: LONG_NAME, isActive: true },
          ]}
          activeOutletId={OUTLET_A}
          unavailable={false}
          switchingId={null}
          online
          pendingCount={0}
          onSelect={jest.fn()}
          {...props}
        />
      </ThemeProvider>,
    );
  }

  it("exposes radio roles, the selected state, and the long name without clipping", async () => {
    await renderSwitcher();
    expect(screen.getAllByRole("radio")).toHaveLength(2);
    expect(screen.getByLabelText("Outlet Outlet A, aktif").props.accessibilityState).toMatchObject({
      checked: true,
    });
    expect(screen.getByText(LONG_NAME)).toBeOnTheScreen();
  });

  it("renders no switcher for a single available outlet", async () => {
    await renderSwitcher({
      outlets: [{ id: OUTLET_A, name: "Outlet A", isActive: true }],
    });
    expect(screen.queryByText("Outlet")).not.toBeOnTheScreen();
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
  });

  it("offers recovery choices and an explicit unavailable message", async () => {
    await renderSwitcher({ activeOutletId: null, unavailable: true });
    expect(screen.getByText("Outlet aktif tidak tersedia")).toBeOnTheScreen();
    expect(screen.getAllByRole("radio")).toHaveLength(2);
  });
});
