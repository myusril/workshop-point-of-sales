import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { Alert } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import KonflikScreen from "@/app/konflik/[clientKey]";
import { ThemeProvider } from "@/src/theme/ThemeProvider";

const mockBack = jest.fn();
const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockResolve = jest.fn(async (..._args: unknown[]) => ({
  attempted: 1,
  applied: 0,
  conflicts: 0,
  retries: 0,
  failed: 0,
  skipped: 0,
  unauthorised: false,
}));
const mockReload = jest.fn(async () => undefined);
const mockRefreshCache = jest.fn(async () => ({ catalog: 0, customers: 0, vehicles: 0, orders: 0, refreshedAt: "" }));

const mockAuth = {
  session: {
    user: { id: "u1", name: "Dewi", email: "dewi@example.com", username: "dewi", phone: "", role: "CASHIER" },
    activeOutletId: "11111111-1111-4111-8111-111111111111",
    outlets: [],
    allowedActions: ["create_sale"],
    idleTimeoutMinutes: 30,
    sessionExpiresAt: "2026-11-27T10:00:00.000Z",
    signedInAt: "2026-11-27T01:00:00.000Z",
    tokenExpiresAt: null,
  },
  canOverrideStock: false as boolean,
};

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ clientKey: "sale-test-000001" }),
  useRouter: () => ({ back: mockBack, replace: mockReplace, push: mockPush }),
}));

jest.mock("@/src/providers/AuthProvider", () => ({
  useAuth: () => mockAuth,
}));

jest.mock("@/src/sync/resolve-conflict", () => {
  const actual = jest.requireActual("@/src/sync/resolve-conflict");
  return {
    ...actual,
    resolveQueuedConflict: (...args: unknown[]) => mockResolve(...args),
  };
});

const baseRow = {
  seq: 1,
  clientKey: "sale-test-000001",
  outletId: "11111111-1111-4111-8111-111111111111",
  state: "CONFLICT" as string,
  attemptCount: 1,
  nextAttemptAt: null,
  lastAttemptAt: "2026-11-27T02:00:00.000Z",
  lastError: null,
  serverOrderId: null,
  serverOrderNumber: null,
  appliedAt: null,
  conflictCode: "STOCK_INSUFFICIENT",
  conflict: {
    code: "STOCK_INSUFFICIENT",
    blocking: true,
    message: "Stok Kampas rem depan tidak mencukupi: lokal 1, server 0.",
    productId: "22222222-2222-4222-8222-222222222222",
    productName: "Kampas rem depan",
    localQuantity: 1,
    serverQuantity: 0,
    plate: "B1234XYZ",
  },
  notices: [],
  resolvedAt: null,
  resolution: null,
  deviceRecordedAt: "2026-11-27T02:00:00.000Z",
  createdAt: "2026-11-27T02:00:00.000Z",
  printCount: 0,
  display: {
    localNumber: "LOKAL-000001",
    total: "299700",
    changeTotal: "300",
    lineCount: 2,
    customerName: "Budi",
    vehiclePlate: "B1234XYZ",
  },
  payload: {
    clientKey: "sale-test-000001",
    outletId: "11111111-1111-4111-8111-111111111111",
    order: {
      kind: "SALE",
      taxRate: 11,
      subtotal: "300000",
      discountTotal: "30000",
      taxTotal: "29700",
      total: "299700",
      lines: [
        {
          lineType: "PRODUCT",
          catalogItemId: "22222222-2222-4222-8222-222222222222",
          description: "Kampas rem depan",
          quantity: 1,
          unitPrice: "250000",
          taxAmount: "24750",
          lineTotal: "250000",
        },
      ],
      payments: [{ method: "CASH", amount: "299700", changeAmount: "300" }],
      deviceRecordedAt: "2026-11-27T02:00:00.000Z",
    },
  },
};

let mockQueue: unknown[] = [];
let mockOnline = true;

jest.mock("@/src/providers/SyncProvider", () => ({
  useSync: () => ({
    queue: mockQueue,
    online: mockOnline,
    reload: mockReload,
    pendingTotal: mockQueue.length,
    conflicts: mockQueue.length,
    failed: 0,
    syncing: false,
    cacheAt: null,
    refreshCache: mockRefreshCache,
    runNow: jest.fn(),
    lastError: null,
    lastSummary: null,
  }),
}));

const mockRuntime = {
  db: {},
  engine: { resolve: jest.fn() },
  refresher: { refreshHistory: jest.fn() },
};

jest.mock("@/src/providers/runtime", () => ({
  getRuntime: () => mockRuntime,
}));

jest.mock("@/src/db/repository", () => ({
  getQueueItem: jest.fn(async () => null),
  getOutletSettings: jest.fn(async () => ({ voidReasonMinLength: 10 })),
}));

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

async function renderConflict() {
  await render(wrap(<KonflikScreen />));
  await screen.findByText("Batalkan transaksi");
}

describe("konflik (Meja v6)", () => {
  let alertSpy: jest.SpyInstance;

  beforeEach(() => {
    mockQueue = [{ ...baseRow }];
    mockOnline = true;
    mockAuth.canOverrideStock = false;
    mockBack.mockClear();
    mockReplace.mockClear();
    mockPush.mockClear();
    mockResolve.mockClear();
    mockReload.mockClear();
    mockRefreshCache.mockClear();
    alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  });

  afterEach(() => {
    alertSpy.mockRestore();
  });

  it("shows product, local quantity, server stock, money, and no override for a Cashier", async () => {
    await renderConflict();
    expect(screen.getAllByText("Stok tidak mencukupi").length).toBeGreaterThan(0);
    expect(screen.getByText("Kampas rem depan")).toBeOnTheScreen();
    expect(screen.getByText("Jumlah lokal")).toBeOnTheScreen();
    expect(screen.getByText("Stok server")).toBeOnTheScreen();
    expect(screen.getByText("Memblokir")).toBeOnTheScreen();
    expect(screen.getByText("Override stok hanya untuk Admin atau Pemilik.")).toBeOnTheScreen();
    expect(screen.queryByText("Setujui dengan override")).toBeNull();
    expect(screen.getByText("Batalkan transaksi")).toBeOnTheScreen();
    expect(screen.getByText("Tinjau nanti")).toBeOnTheScreen();
    expect(screen.getByText(/Refund bila dibatalkan: Rp 299\.700/)).toBeOnTheScreen();
  });

  it("explains that a decision needs a connection and does not open the confirmation", async () => {
    mockOnline = false;
    await renderConflict();
    expect(
      screen.getByText(/Keputusan konflik memerlukan koneksi\. Transaksi tetap tertahan/),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Batalkan transaksi"));
    await fireEvent.changeText(screen.getByLabelText("Alasan pembatalan (wajib)"), "stok beda lagi");
    await fireEvent.press(screen.getByRole("button", { name: "Batalkan transaksi" }));

    expect(screen.getByText("Keputusan konflik memerlukan koneksi ke server.")).toBeOnTheScreen();
    expect(alertSpy).not.toHaveBeenCalled();
    expect(mockResolve).not.toHaveBeenCalled();
  });

  it("requires a minimum reason before the destructive action is enabled", async () => {
    await renderConflict();
    await fireEvent.press(screen.getByText("Batalkan transaksi"));
    expect(screen.getByRole("button", { name: "Batalkan transaksi" })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText("Alasan pembatalan (wajib)"), "pendek");
    expect(screen.getByText("Alasan minimal 10 karakter.")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Batalkan transaksi" })).toBeDisabled();
  });

  it("confirms a void with the refund amount and records it as a refund", async () => {
    await renderConflict();
    await fireEvent.press(screen.getByText("Batalkan transaksi"));
    await fireEvent.changeText(
      screen.getByLabelText("Alasan pembatalan (wajib)"),
      "stok fisik berbeda, pelanggan setuju batal",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Batalkan transaksi" }));

    expect(alertSpy).toHaveBeenCalledTimes(1);
    const [title, message, buttons] = alertSpy.mock.calls[0] as [
      string,
      string,
      { onPress?: () => void }[],
    ];
    expect(title).toBe("Batalkan transaksi?");
    expect(message).toMatch(/Pengembalian dana Rp\s299\.700 dicatat sebagai refund\./);

    await act(async () => {
      buttons[1]?.onPress?.();
    });
    await waitFor(() =>
      expect(mockResolve).toHaveBeenCalledWith(
        expect.objectContaining({ action: "VOID", reason: "stok fisik berbeda, pelanggan setuju batal" }),
      ),
    );
    expect(mockReplace).toHaveBeenCalledWith("/jual/struk/sale-test-000001");
  });

  it("lets an Admin override only after the override reason is long enough", async () => {
    mockAuth.canOverrideStock = true;
    await renderConflict();
    await fireEvent.press(screen.getByRole("button", { name: "Setujui dengan override" }));
    expect(screen.getByText("Alasan override (wajib)")).toBeOnTheScreen();
    const submit = screen.getByRole("button", { name: "Setujui dengan override" });
    expect(submit).toBeDisabled();

    await fireEvent.changeText(
      screen.getByLabelText("Alasan override (wajib)"),
      "stok server sudah diperbaiki pagi ini",
    );
    expect(submit).toBeEnabled();
    await fireEvent.press(submit);

    const [title, , buttons] = alertSpy.mock.calls[0] as [
      string,
      string,
      { onPress?: () => void }[],
    ];
    expect(title).toBe("Setujui dengan override?");
    await act(async () => {
      buttons[1]?.onPress?.();
    });
    await waitFor(() =>
      expect(mockResolve).toHaveBeenCalledWith(
        expect.objectContaining({ action: "OVERRIDE" }),
      ),
    );
  });

  it("shows the resolved void state with a receipt action and no decision buttons", async () => {
    mockQueue = [{ ...baseRow, state: "VOIDED" }];
    await render(wrap(<KonflikScreen />));
    expect(await screen.findByText("Transaksi dibatalkan")).toBeOnTheScreen();
    expect(screen.getByText("Tidak ada pengurangan stok; refund tercatat di server.")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Lihat struk" })).toBeOnTheScreen();
    expect(screen.queryByText("Tinjau nanti")).toBeNull();
  });

  it("asks for confirmation before leaving an unresolved conflict", async () => {
    await renderConflict();
    await fireEvent.press(screen.getByLabelText("Kembali"));
    expect(alertSpy).toHaveBeenCalledWith(
      "Tinjau nanti?",
      "Konflik tetap tampil dengan tanda sampai ada keputusan eksplisit.",
      expect.any(Array),
    );
  });
});
