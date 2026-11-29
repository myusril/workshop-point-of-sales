import { Alert } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import LainnyaScreen from "@/app/(tabs)/lainnya";
import SinkronScreen from "@/app/sinkron/index";
import RiwayatKendaraanScreen from "@/app/kendaraan/[id]";
import { QueueNotEmptyError } from "@/src/providers/AuthProvider";
import { ThemeProvider } from "@/src/theme/ThemeProvider";

/**
 * P5 — the Lainnya outlet switcher must refuse offline, block on pending sales
 * with the count and queue path, announce success, and show the explicit
 * unavailable state with recovery choices.
 */

const OUTLET_A = "11111111-1111-4111-8111-111111111111";
const OUTLET_B = "44444444-4444-4444-8444-444444444444";
const LONG_NAME = "Bengkel Jaya Motor Cabang Raya Serpong Sektor Sembilan Blok C";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({ id: "vehicle-1" }),
}));

const mockAuth = {
  session: {
    user: {
      id: "user-cashier",
      name: "Dewi",
      email: "dewi@example.com",
      username: "dewi",
      phone: "",
      role: "CASHIER" as const,
    },
    activeOutletId: OUTLET_A,
    outlets: [
      { id: OUTLET_A, name: "Outlet A", isActive: true },
      { id: OUTLET_B, name: LONG_NAME, isActive: true },
    ],
    allowedActions: ["create_sale"],
    idleTimeoutMinutes: 30,
    sessionExpiresAt: "2026-11-27T10:00:00.000Z",
    signedInAt: "2026-11-27T01:00:00.000Z",
    tokenExpiresAt: null,
  },
  activeOutletId: OUTLET_A as string | null,
  outletUnavailable: false,
  hasPin: true,
  switchOutlet: jest.fn(),
  pendingCount: jest.fn(async () => 0),
  signOut: jest.fn(),
  lock: jest.fn(),
};

jest.mock("@/src/providers/AuthProvider", () => {
  class QueueNotEmptyError extends Error {
    readonly pending: number;

    constructor(pending: number) {
      super(`${pending} transaksi belum tersinkron.`);
      this.name = "QueueNotEmptyError";
      this.pending = pending;
    }
  }
  return { useAuth: () => mockAuth, QueueNotEmptyError };
});

const mockSync = {
  online: true,
  pendingTotal: 0,
  conflicts: 0,
  failed: 0,
  syncing: false,
  foreignPending: 0,
  preservedPending: 0,
  outletUnavailable: false,
  queue: [] as unknown[],
  lastError: null as string | null,
  lastSummary: null as unknown,
  refreshCache: jest.fn(async () => undefined),
  runNow: jest.fn(async () => null),
  reload: jest.fn(async () => undefined),
};

jest.mock("@/src/providers/runtime", () => ({
  getRuntime: () => ({
    db: {},
    refresher: { refreshHistory: jest.fn(), refreshAll: jest.fn() },
  }),
}));

jest.mock("@/src/providers/SyncProvider", () => ({
  useSync: () => mockSync,
}));


function renderScreen() {
  return render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 360, height: 800 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <ThemeProvider>
        <LainnyaScreen />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth.activeOutletId = OUTLET_A;
  mockAuth.outletUnavailable = false;
  mockAuth.session.activeOutletId = OUTLET_A;
  mockAuth.session.outlets = [
    { id: OUTLET_A, name: "Outlet A", isActive: true },
    { id: OUTLET_B, name: LONG_NAME, isActive: true },
  ];
  mockSync.online = true;
  mockSync.pendingTotal = 0;
  mockSync.preservedPending = 0;
  mockSync.outletUnavailable = false;
  mockSync.queue = [];
  mockSync.lastError = null;
});

describe("Lainnya outlet switching", () => {
  it("switches, reloads the new outlet, and announces the result", async () => {
    mockAuth.switchOutlet.mockResolvedValueOnce({ outletId: OUTLET_B });
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await renderScreen();

    fireEvent.press(screen.getByLabelText(`Outlet ${LONG_NAME}`));

    await waitFor(() => expect(mockAuth.switchOutlet).toHaveBeenCalledWith(OUTLET_B));
    await waitFor(() => expect(mockSync.refreshCache).toHaveBeenCalledWith(OUTLET_B));
    expect(alert).toHaveBeenCalledWith("Outlet diganti", expect.stringContaining(LONG_NAME), [
      { text: "Mengerti" },
    ]);
  });

  it("disables the switch offline with a visible reason and leaves the selection alone", async () => {
    mockSync.online = false;
    mockSync.pendingTotal = 1;
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await renderScreen();

    fireEvent.press(screen.getByLabelText(`Outlet ${LONG_NAME}`));

    expect(mockAuth.switchOutlet).not.toHaveBeenCalled();
    expect(alert).not.toHaveBeenCalled();
    expect(screen.getByText("Ganti outlet memerlukan koneksi; outlet saat ini tidak berubah.")).toBeOnTheScreen();
    expect(
      screen.getByLabelText(`Outlet ${LONG_NAME}`).props.accessibilityState,
    ).toMatchObject({ disabled: true });
  });

  it("does not report a change when the active outlet is tapped", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await renderScreen();

    fireEvent.press(screen.getByLabelText("Outlet Outlet A, aktif"));

    expect(mockAuth.switchOutlet).not.toHaveBeenCalled();
    expect(alert).not.toHaveBeenCalled();
  });

  it("blocks on pending sales with the count and a queue path", async () => {
    mockAuth.switchOutlet.mockRejectedValueOnce(new QueueNotEmptyError(2));
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await renderScreen();

    fireEvent.press(screen.getByLabelText(`Outlet ${LONG_NAME}`));

    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        "2 transaksi belum tersinkron",
        expect.any(String),
        expect.any(Array),
      ),
    );
    const buttons = alert.mock.calls[0]?.[2] as { text: string; onPress?: () => void }[];
    const queueButton = buttons.find((button) => button.text === "Buka antrean");
    await act(async () => queueButton?.onPress?.());
    expect(mockPush).toHaveBeenCalledWith("/sinkron");
  });

  it("shows the explicit unavailable state with recovery choices", async () => {
    mockAuth.activeOutletId = null;
    mockAuth.outletUnavailable = true;
    mockSync.preservedPending = 2;
    await renderScreen();

    expect(screen.getByText("Outlet aktif tidak tersedia")).toBeOnTheScreen();
    expect(screen.getByText(/2 transaksi tersimpan untuk outlet yang tidak aktif/)).toBeOnTheScreen();
    expect(screen.getAllByRole("radio")).toHaveLength(2);
    expect(screen.queryByText("✓")).not.toBeOnTheScreen();
  });

  it("never claims an empty queue while preserving another outlet's sales", async () => {
    mockAuth.activeOutletId = null;
    mockAuth.outletUnavailable = true;
    mockSync.outletUnavailable = true;
    mockSync.preservedPending = 3;
    await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 360, height: 800 },
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        }}
      >
        <ThemeProvider>
          <SinkronScreen />
        </ThemeProvider>
      </SafeAreaProvider>,
    );

    expect(screen.getAllByText(/3 transaksi tersimpan untuk outlet yang tidak aktif/).length).toBeGreaterThan(0);
    expect(screen.getByText("Antrean outlet tidak aktif")).toBeOnTheScreen();
    expect(screen.queryByText("Antrean kosong")).not.toBeOnTheScreen();
    expect(screen.getByText(/Sinkronisasi memerlukan outlet aktif/)).toBeOnTheScreen();
    expect(screen.getByText("Pilih outlet di Lainnya")).toBeOnTheScreen();
  });

  it("shows the unavailable recovery on the vehicle history detail", async () => {
    mockAuth.activeOutletId = null;
    mockAuth.outletUnavailable = true;
    await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 360, height: 800 },
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        }}
      >
        <ThemeProvider>
          <RiwayatKendaraanScreen />
        </ThemeProvider>
      </SafeAreaProvider>,
    );

    expect(screen.getByText("Outlet aktif tidak tersedia")).toBeOnTheScreen();
    expect(screen.getByText("Pilih outlet di Lainnya")).toBeOnTheScreen();
    expect(screen.queryByText("Riwayat belum tersimpan")).not.toBeOnTheScreen();
  });

  it("keeps the single-outlet presentation without a switcher", async () => {
    mockAuth.session.outlets = [{ id: OUTLET_A, name: "Outlet A", isActive: true }];
    await renderScreen();

    expect(screen.queryByText("Outlet")).not.toBeOnTheScreen();
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
  });
});
