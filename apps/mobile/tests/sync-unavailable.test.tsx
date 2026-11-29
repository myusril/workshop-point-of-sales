import { Pressable, Text } from "react-native";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

import type { SqlDatabase } from "@/src/db/executor";
import { migrate } from "@/src/db/repository";
import { SyncProvider, useSync } from "@/src/providers/SyncProvider";
import { createNodeSqlDatabase } from "./helpers/node-sqlite";

/**
 * P5 — with no active outlet the preserved queue stays visible and honest, but
 * neither an upload nor an outlet-scoped read may run; an explicit post-switch
 * refresh target still loads that outlet.
 */

const OUTLET_A = "11111111-1111-4111-8111-111111111111";
const OUTLET_B = "44444444-4444-4444-8444-444444444444";

const mockNetState: {
  connected: boolean;
  listeners: ((state: { isConnected: boolean }) => void)[];
} = { connected: true, listeners: [] };

jest.mock("@react-native-community/netinfo", () => ({
  __esModule: true,
  default: {
    fetch: async () => ({ isConnected: mockNetState.connected }),
    addEventListener: (listener: (state: { isConnected: boolean }) => void) => {
      mockNetState.listeners.push(listener);
      return () => {
        mockNetState.listeners = mockNetState.listeners.filter((entry) => entry !== listener);
      };
    },
  },
}));

const mockAuth: { status: "signedIn"; activeOutletId: string | null } = {
  status: "signedIn",
  activeOutletId: null,
};

jest.mock("@/src/providers/AuthProvider", () => ({
  useAuth: () => mockAuth,
}));

let mockDb: SqlDatabase;
const mockRefreshAll = jest.fn(async () => ({
  catalog: 0,
  customers: 0,
  vehicles: 0,
  orders: 0,
  refreshedAt: "2026-11-27T02:00:00.000Z",
}));
const mockEngineRun = jest.fn(async () => ({
  attempted: 0,
  applied: 0,
  conflicts: 0,
  retries: 0,
  failed: 0,
  skipped: 0,
  unauthorised: false,
}));

jest.mock("@/src/providers/runtime", () => ({
  getRuntime: () => ({
    db: mockDb,
    refresher: { refreshAll: mockRefreshAll, refreshHistory: jest.fn(), isRefreshing: () => false },
    engine: { run: mockEngineRun, resolve: jest.fn(), isRunning: () => false },
    events: {},
  }),
}));

function Probe() {
  const sync = useSync();
  return (
    <>
      <Text testID="pending">{String(sync.pendingTotal)}</Text>
      <Text testID="preserved">{String(sync.preservedPending)}</Text>
      <Text testID="rows">{String(sync.queue.length)}</Text>
      <Text testID="error">{sync.lastError ?? ""}</Text>
      <Pressable testID="refresh" onPress={() => void sync.refreshCache()} accessibilityRole="button" accessibilityLabel="Muat ulang">
        <Text>Muat ulang</Text>
      </Pressable>
      <Pressable testID="refresh-target" onPress={() => void sync.refreshCache(OUTLET_B)} accessibilityRole="button" accessibilityLabel="Muat ulang target">
        <Text>Muat ulang target</Text>
      </Pressable>
      <Pressable testID="sync" onPress={() => void sync.runNow(true)} accessibilityRole="button" accessibilityLabel="Sinkronkan">
        <Text>Sinkronkan</Text>
      </Pressable>
    </>
  );
}

beforeEach(async () => {
  jest.clearAllMocks();
  mockNetState.connected = true;
  mockNetState.listeners = [];
  mockAuth.activeOutletId = null;
  mockDb = createNodeSqlDatabase();
  await migrate(mockDb);
  await mockDb.run(
    `INSERT INTO local_orders
      (client_key, outlet_id, payload, receipt, display, device_recorded_at, print_count, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
    ["sale-a-000001", OUTLET_A, "{}", "{}", "{}", "2026-11-27T02:00:00.000Z", "2026-11-27T02:00:00.000Z"],
  );
  await mockDb.run(
    "INSERT INTO outbox (client_key, state, updated_at) VALUES (?, 'QUEUED', ?)",
    ["sale-a-000001", "2026-11-27T02:00:00.000Z"],
  );
});

afterEach(async () => {
  await mockDb.close();
});

describe("sync provider with an unavailable active outlet", () => {
  it("reports the preserved queue while running no upload or scoped load", async () => {
    await render(
      <SyncProvider>
        <Probe />
      </SyncProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("preserved").props.children).toBe("1"));
    // The count is honest, but no row detail or receipt is exposed without an
    // active outlet on a shared device.
    expect(screen.getByTestId("pending").props.children).toBe("0");
    expect(screen.getByTestId("rows").props.children).toBe("0");

    fireEvent.press(screen.getByTestId("sync"));
    await waitFor(() =>
      expect(screen.getByTestId("error").props.children).toContain("Outlet aktif tidak tersedia"),
    );
    expect(mockEngineRun).not.toHaveBeenCalled();

    fireEvent.press(screen.getByTestId("refresh"));
    expect(mockRefreshAll).not.toHaveBeenCalled();
  });

  it("refreshes an explicit post-switch outlet even before the ref updates", async () => {
    await render(
      <SyncProvider>
        <Probe />
      </SyncProvider>,
    );

    fireEvent.press(screen.getByTestId("refresh-target"));
    await waitFor(() => expect(mockRefreshAll).toHaveBeenCalledWith(OUTLET_B));
  });
});
