import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import SinkronScreen from "@/app/sinkron/index";
import { ThemeProvider } from "@/src/theme/ThemeProvider";

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockMakeQueueDue = jest.fn(async (..._args: unknown[]) => undefined);
const mockMakeItemDue = jest.fn(async (..._args: unknown[]) => undefined);
const mockRequeueItem = jest.fn(async (..._args: unknown[]) => undefined);
const mockRunNow = jest.fn(async () => ({
  attempted: 1,
  applied: 1,
  conflicts: 0,
  retries: 0,
  failed: 0,
  skipped: 0,
  unauthorised: false,
}));
const mockReload = jest.fn(async () => undefined);
const mockRefreshCache = jest.fn(async () => ({
  catalog: 0,
  customers: 0,
  vehicles: 0,
  orders: 0,
  refreshedAt: "",
}));

const baseSync = {
  online: true,
  syncing: false,
  queue: [] as unknown[],
  pendingTotal: 0,
  conflicts: 0,
  failed: 0,
  foreignPending: 0,
  preservedPending: 0,
  outletUnavailable: false,
  lastError: null as string | null,
  lastSummary: null as { applied: number; conflicts: number; retries: number; failed: number } | null,
  runNow: mockRunNow,
  reload: mockReload,
  refreshCache: mockRefreshCache,
};

let mockSync = { ...baseSync };

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, back: mockBack, replace: jest.fn() }),
}));

jest.mock("@/src/providers/SyncProvider", () => ({
  useSync: () => mockSync,
}));

const mockRuntime = { db: {} };

jest.mock("@/src/providers/runtime", () => ({
  getRuntime: () => mockRuntime,
}));

jest.mock("@/src/db/repository", () => ({
  makeQueueDue: (...args: unknown[]) => mockMakeQueueDue(...args),
  makeItemDue: (...args: unknown[]) => mockMakeItemDue(...args),
  requeueItem: (...args: unknown[]) => mockRequeueItem(...args),
}));

const conflictRow = {
  clientKey: "sale-conflict-1",
  state: "CONFLICT",
  attemptCount: 2,
  nextAttemptAt: null,
  lastError: null,
  serverOrderNumber: null,
  deviceRecordedAt: "2026-11-27T02:00:00.000Z",
  display: { localNumber: "LOKAL-000002", total: "299700" },
  conflict: { message: "Stok Kampas rem depan tidak mencukupi." },
};

const retryRow = {
  clientKey: "sale-retry-1",
  state: "RETRY",
  attemptCount: 1,
  nextAttemptAt: "2026-11-27T02:05:00.000Z",
  lastError: "Server sibuk.",
  serverOrderNumber: null,
  deviceRecordedAt: "2026-11-27T02:00:00.000Z",
  display: { localNumber: "LOKAL-000003", total: "150000" },
  conflict: null,
};

function wrap(children: ReactNode) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <ThemeProvider mode="light">{children}</ThemeProvider>
    </SafeAreaProvider>
  );
}

describe("sinkron (Meja v6)", () => {
  beforeEach(() => {
    mockPush.mockClear();
    mockBack.mockClear();
    mockMakeQueueDue.mockClear();
    mockMakeItemDue.mockClear();
    mockRequeueItem.mockClear();
    mockRunNow.mockClear();
    mockReload.mockClear();
    mockRefreshCache.mockClear();
    mockSync = { ...baseSync };
  });

  it("states offline honestly and disables the server action", async () => {
    mockSync = { ...baseSync, online: false, pendingTotal: 2 };
    await render(wrap(<SinkronScreen />));
    expect(screen.getByText("Offline")).toBeOnTheScreen();
    expect(screen.getByText(/Anda offline\. Transaksi baru tetap bisa dibuat/)).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Sinkronkan sekarang" })).toBeDisabled();
  });

  it("makes the queue due once and reports the empty state", async () => {
    await render(wrap(<SinkronScreen />));
    expect(screen.getByText("Tidak ada transaksi menunggu.")).toBeOnTheScreen();
    expect(screen.getByText("Antrean kosong")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Sinkronkan sekarang" }));
    await waitFor(() => expect(mockMakeQueueDue).toHaveBeenCalledTimes(1));
    expect(mockReload).toHaveBeenCalledTimes(1);
    expect(mockRunNow).toHaveBeenCalledWith(true);
  });

  it("shows the pending, conflict, failure, and foreign-outlet counts together", async () => {
    mockSync = {
      ...baseSync,
      queue: [conflictRow, retryRow],
      pendingTotal: 1,
      conflicts: 1,
      failed: 1,
      foreignPending: 2,
      lastSummary: { applied: 3, conflicts: 1, retries: 2, failed: 0 },
    };
    await render(wrap(<SinkronScreen />));
    expect(
      screen.getByText(
        "3 transaksi menunggu · 1 perlu tinjauan · 1 gagal permanen · 2 dari outlet lain.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText(/Percobaan terakhir: 3 tersinkron, 1 konflik, 2 dicoba ulang, 0 gagal\./)).toBeOnTheScreen();
    expect(screen.getByText(/2 transaksi dari outlet lain menunggu sinkron/)).toBeOnTheScreen();
  });

  it("routes a conflict row to its explicit decision", async () => {
    mockSync = { ...baseSync, queue: [conflictRow], pendingTotal: 1, conflicts: 1 };
    await render(wrap(<SinkronScreen />));
    expect(screen.getByText("Perlu tinjauan")).toBeOnTheScreen();
    expect(screen.getByText("Stok Kampas rem depan tidak mencukupi.")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Tinjau konflik" }));
    expect(mockPush).toHaveBeenCalledWith("/konflik/sale-conflict-1");
  });

  it("keeps retry visible but disabled without a connection", async () => {
    mockSync = { ...baseSync, online: false, queue: [retryRow], pendingTotal: 1, failed: 1 };
    await render(wrap(<SinkronScreen />));
    expect(screen.getByRole("button", { name: "Kirim ulang" })).toBeDisabled();
    expect(screen.getByText(/Berikutnya: 27 Nov 2026/)).toBeOnTheScreen();
  });

  it("retries one item idempotently and runs the queue again", async () => {
    mockSync = { ...baseSync, online: true, queue: [retryRow], pendingTotal: 1, failed: 1 };
    await render(wrap(<SinkronScreen />));
    await fireEvent.press(screen.getByRole("button", { name: "Kirim ulang" }));
    await waitFor(() => expect(mockMakeItemDue).toHaveBeenCalledTimes(1));
    expect(mockRequeueItem).toHaveBeenCalledWith({}, "sale-retry-1", expect.any(String));
    expect(mockRunNow).toHaveBeenCalledWith(true);
  });

  it("surfaces a global sync failure without hiding the rows", async () => {
    mockSync = {
      ...baseSync,
      queue: [retryRow],
      pendingTotal: 1,
      failed: 1,
      lastError: "Sinkron gagal. Akan dicoba lagi otomatis.",
    };
    await render(wrap(<SinkronScreen />));
    expect(screen.getByText("Sinkron gagal. Akan dicoba lagi otomatis.")).toBeOnTheScreen();
    expect(screen.getByText("LOKAL-000003")).toBeOnTheScreen();
    expect(screen.getByText("Server sibuk.")).toBeOnTheScreen();
  });

  it("preserves the queue for an inactive outlet and points to the switch", async () => {
    mockSync = {
      ...baseSync,
      outletUnavailable: true,
      preservedPending: 4,
      pendingTotal: 0,
    };
    await render(wrap(<SinkronScreen />));
    expect(screen.getByText("Antrean outlet tidak aktif")).toBeOnTheScreen();
    expect(
      screen.getAllByText(/4 transaksi tersimpan untuk outlet yang tidak aktif/).length,
    ).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Sinkronkan sekarang" })).toBeDisabled();
    await fireEvent.press(screen.getByLabelText("Pilih outlet di Lainnya"));
    expect(mockPush).toHaveBeenCalledWith("/lainnya");
  });

  it("explains that a manual refresh needs a connection", async () => {
    mockSync = { ...baseSync, online: false };
    await render(wrap(<SinkronScreen />));
    await fireEvent.press(screen.getByLabelText("Muat ulang katalog, pelanggan, dan stok"));
    expect(screen.getByText("Muat ulang data memerlukan koneksi.")).toBeOnTheScreen();
  });
});
