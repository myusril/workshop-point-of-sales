import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import KendaraanScreen from "@/app/kendaraan/index";
import RiwayatKendaraanScreen from "@/app/kendaraan/[id]";
import { ThemeProvider } from "@/src/theme/ThemeProvider";

const TEST_OUTLET = "11111111-1111-4111-8111-111111111111";
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockListVehicles = jest.fn();
const mockGetVehicleHistory = jest.fn();
const mockRefreshHistory = jest.fn();

let mockOutletUnavailable = false;
let mockOnline = true;

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ id: "vehicle-1" }),
  useRouter: () => ({ push: mockPush, back: mockBack, replace: jest.fn() }),
}));

jest.mock("@/src/providers/AuthProvider", () => ({
  useAuth: () => ({
    activeOutletId: TEST_OUTLET,
    outletUnavailable: mockOutletUnavailable,
  }),
}));

jest.mock("@/src/providers/SyncProvider", () => ({
  useSync: () => ({ online: mockOnline }),
}));

const mockRuntime = {
  db: {},
  refresher: { refreshHistory: mockRefreshHistory },
};

jest.mock("@/src/providers/runtime", () => ({
  getRuntime: () => mockRuntime,
}));

jest.mock("@/src/db/repository", () => ({
  listVehicles: (...args: unknown[]) => mockListVehicles(...args),
  getVehicleHistory: (...args: unknown[]) => mockGetVehicleHistory(...args),
}));

const vehicles = [
  {
    id: "vehicle-1",
    plate: "B1234XYZ",
    brand: "Honda",
    model: "Beat",
    customerId: "customer-1",
    customerName: "Budi",
    updatedAt: "2026-11-27T02:00:00.000Z",
  },
  {
    id: "vehicle-2",
    plate: "D9876AB",
    brand: "Yamaha",
    model: "NMAX",
    customerId: "customer-2",
    customerName: "Sari",
    updatedAt: "2026-11-27T02:00:00.000Z",
  },
];

const historyResponse = {
  vehicle: {
    id: "44444444-4444-4444-8444-444444444444",
    normalizedPlate: "B1234XYZ",
    brand: "Honda",
    model: "Beat",
    year: 2020,
    color: "Hitam",
    odometer: 24500,
    customerId: "55555555-5555-4555-8555-555555555555",
    customerName: "Budi",
    customerAnonymized: false,
    createdAt: "2026-11-20T02:00:00.000Z",
    updatedAt: "2026-11-27T02:00:00.000Z",
  },
  orders: [
    {
      id: "66666666-6666-4666-8666-666666666666",
      orderNumber: "INV-0001",
      kind: "SALE",
      status: "PAID",
      createdAt: "2026-11-27T02:00:00.000Z",
      completedAt: "2026-11-27T02:30:00.000Z",
      paidAt: "2026-11-27T02:30:00.000Z",
      outletId: TEST_OUTLET,
      outletName: "Outlet A",
      odometer: 24500,
      total: "299700",
      paidTotal: "299700",
      balanceDue: "0",
      paymentStatus: "PAID",
      lines: [
        { lineType: "PRODUCT", description: "Kampas rem depan", quantity: 2, lineTotal: "299700" },
      ],
    },
  ],
  page: 1,
  pageSize: 25,
  total: 1,
  totalPages: 1,
  totals: { visits: 1, totalSpent: "299700", outstanding: "50000" },
  scope: { allOutlets: false, outletId: TEST_OUTLET, outletName: "Outlet A" },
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

describe("kendaraan index (Meja v6)", () => {
  beforeEach(() => {
    mockPush.mockClear();
    mockBack.mockClear();
    mockListVehicles.mockReset();
    mockOutletUnavailable = false;
    mockOnline = true;
  });

  it("shows a skeleton while the outlet-scoped read settles, then the rows", async () => {
    let resolveList: ((value: typeof vehicles) => void) | undefined;
    mockListVehicles.mockImplementation(
      () => new Promise<typeof vehicles>((resolve) => { resolveList = resolve; }),
    );
    await render(wrap(<KendaraanScreen />));
    expect(screen.getByLabelText("Memuat kendaraan…")).toBeOnTheScreen();

    await act(async () => {
      resolveList?.(vehicles);
    });
    expect(await screen.findByLabelText("Buka riwayat B1234XYZ")).toBeOnTheScreen();
    expect(screen.getByText("Honda Beat · Budi")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Buka riwayat B1234XYZ"));
    expect(mockPush).toHaveBeenCalledWith("/kendaraan/vehicle-1");
  });

  it("searches through the same outlet-scoped read", async () => {
    mockListVehicles.mockResolvedValue(vehicles);
    await render(wrap(<KendaraanScreen />));
    await screen.findByLabelText("Buka riwayat B1234XYZ");

    await fireEvent.changeText(screen.getByLabelText("Cari nomor polisi atau model"), "NMAX");
    await waitFor(() =>
      expect(mockListVehicles).toHaveBeenLastCalledWith({}, TEST_OUTLET, "NMAX"),
    );
  });

  it("shows an honest empty state distinct from a read failure", async () => {
    mockListVehicles.mockResolvedValue([]);
    await render(wrap(<KendaraanScreen />));
    expect(await screen.findByText("Belum ada kendaraan tersimpan")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Belum ada kendaraan di outlet ini. Kendaraan baru didaftarkan lewat aplikasi web.",
      ),
    ).toBeOnTheScreen();
  });

  it("separates a no-result search from an empty cache and clears the query", async () => {
    mockListVehicles.mockResolvedValue([]);
    await render(wrap(<KendaraanScreen />));
    await screen.findByText("Belum ada kendaraan tersimpan");

    await fireEvent.changeText(screen.getByLabelText("Cari nomor polisi atau model"), "ZXCV");
    expect(await screen.findByText("Tidak ditemukan")).toBeOnTheScreen();
    expect(screen.queryByText("Belum ada kendaraan tersimpan")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Hapus pencarian" }));
    expect(screen.getByLabelText("Cari nomor polisi atau model")).toHaveDisplayValue("");
  });

  it("shows a retry path when the local read fails, never an empty list", async () => {
    mockListVehicles.mockRejectedValueOnce(new Error("sqlite busy")).mockResolvedValueOnce(vehicles);
    await render(wrap(<KendaraanScreen />));
    expect(
      await screen.findByText("Daftar kendaraan tidak dapat dibaca dari perangkat."),
    ).toBeOnTheScreen();
    expect(screen.queryByText("Belum ada kendaraan tersimpan")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "Coba lagi" }));
    expect(await screen.findByLabelText("Buka riwayat B1234XYZ")).toBeOnTheScreen();
  });

  it("labels cached history while offline", async () => {
    mockOnline = false;
    mockListVehicles.mockResolvedValue(vehicles);
    await render(wrap(<KendaraanScreen />));
    expect(screen.getByText(/Riwayat yang pernah dibuka tetap bisa dibaca offline/)).toBeOnTheScreen();
  });

  it("refuses to render an outlet-less list and points to the switch", async () => {
    mockOutletUnavailable = true;
    mockListVehicles.mockResolvedValue(vehicles);
    await render(wrap(<KendaraanScreen />));
    expect(screen.getByText("Outlet aktif tidak tersedia")).toBeOnTheScreen();
    expect(screen.queryByLabelText("Cari nomor polisi atau model")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Pilih outlet di Lainnya"));
    expect(mockPush).toHaveBeenCalledWith("/lainnya");
  });
});

describe("kendaraan history (Meja v6)", () => {
  beforeEach(() => {
    mockPush.mockClear();
    mockBack.mockClear();
    mockListVehicles.mockReset();
    mockGetVehicleHistory.mockReset();
    mockRefreshHistory.mockReset();
    mockOutletUnavailable = false;
    mockOnline = true;
  });

  it("renders the cached body, visit totals, outstanding balance, and paid status", async () => {
    mockGetVehicleHistory.mockResolvedValue({
      payload: historyResponse,
      cachedAt: "2026-11-27T03:00:00.000Z",
    });
    mockRefreshHistory.mockResolvedValue(undefined);

    await render(wrap(<RiwayatKendaraanScreen />));
    expect(await screen.findByText("Honda Beat · 2020")).toBeOnTheScreen();
    expect(screen.getByText("Budi")).toBeOnTheScreen();
    expect(screen.getByText("Kunjungan")).toBeOnTheScreen();
    expect(screen.getByText("Total belanja")).toBeOnTheScreen();
    expect(screen.getByText("Sisa tagihan")).toBeOnTheScreen();
    expect(screen.getByText("Dibayar")).toBeOnTheScreen();
    expect(screen.getByText("INV-0001")).toBeOnTheScreen();
    expect(screen.getByText("2× Kampas rem depan")).toBeOnTheScreen();
    expect(screen.getByText(/Tersimpan 27 Nov 2026/)).toBeOnTheScreen();
  });

  it("keeps the cached body and says the refresh failed", async () => {
    mockGetVehicleHistory.mockResolvedValue({ payload: historyResponse, cachedAt: null });
    mockRefreshHistory.mockRejectedValue(new Error("offline"));
    await render(wrap(<RiwayatKendaraanScreen />));

    expect(await screen.findByText("Honda Beat · 2020")).toBeOnTheScreen();
    expect(
      screen.getByText("Riwayat terbaru tidak dapat dimuat. Menampilkan data tersimpan."),
    ).toBeOnTheScreen();
  });

  it("does not claim cached data when a refresh fails with no cache, and offers retry", async () => {
    mockGetVehicleHistory.mockResolvedValue(null);
    mockRefreshHistory.mockRejectedValue(new Error("offline"));
    await render(wrap(<RiwayatKendaraanScreen />));

    expect(
      await screen.findByText("Riwayat gagal dimuat. Periksa koneksi lalu coba lagi."),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/Menampilkan data tersimpan/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Coba lagi" }));
    await waitFor(() => expect(mockRefreshHistory).toHaveBeenCalledTimes(2));
  });

  it("shows the empty-state explanation for an uncached vehicle while offline", async () => {
    mockOnline = false;
    mockGetVehicleHistory.mockResolvedValue(null);
    await render(wrap(<RiwayatKendaraanScreen />));

    expect(await screen.findByText("Riwayat belum tersimpan")).toBeOnTheScreen();
    expect(screen.getByText("Membaca riwayat tersimpan tanpa koneksi.")).toBeOnTheScreen();
    expect(mockRefreshHistory).not.toHaveBeenCalled();
  });

  it("shows an explicit unavailable state and no cached body without an active outlet", async () => {
    mockOutletUnavailable = true;
    await render(wrap(<RiwayatKendaraanScreen />));
    expect(
      screen.getByText("Riwayat outlet sebelumnya tidak dimuat. Pilih outlet aktif untuk melanjutkan."),
    ).toBeOnTheScreen();
    expect(screen.queryByText("Riwayat belum tersimpan")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Pilih outlet di Lainnya"));
    expect(mockPush).toHaveBeenCalledWith("/lainnya");
  });

  it("renders an order with no lines as a history entry with the empty-list state", async () => {
    mockGetVehicleHistory.mockResolvedValue({
      payload: { ...historyResponse, orders: [] },
      cachedAt: null,
    });
    mockRefreshHistory.mockResolvedValue(undefined);
    await render(wrap(<RiwayatKendaraanScreen />));
    expect(await screen.findByText("Belum ada riwayat")).toBeOnTheScreen();
  });
});
