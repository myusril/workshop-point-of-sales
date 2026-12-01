import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import PelangganScreen from "@/app/pelanggan/index";
import PesananDetailScreen from "@/app/pesanan/[id]";
import { ThemeProvider } from "@/src/theme/ThemeProvider";
import { Notice } from "@/src/ui";

const TEST_OUTLET = "11111111-1111-4111-8111-111111111111";
const ORDER_ID = "22222222-2222-4222-8222-222222222222";
const CUSTOMER_ID = "33333333-3333-4333-8333-333333333333";
const VEHICLE_ID = "44444444-4444-4444-8444-444444444444";
const LINE_ID = "55555555-5555-4555-8555-555555555555";
const PAYMENT_ID = "66666666-6666-4666-8666-666666666666";

const mockBack = jest.fn();
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockListCustomers = jest.fn();
const mockGetCachedOrder = jest.fn();
const mockCacheOrderDetail = jest.fn();
const mockOrderDetail = jest.fn();

let mockOnline = true;
let mockOutletUnavailable = false;

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ id: "22222222-2222-4222-8222-222222222222" }),
  useRouter: () => ({ back: mockBack, push: mockPush, replace: mockReplace }),
}));

jest.mock("@/src/providers/AuthProvider", () => ({
  useAuth: () => ({
    session: { activeOutletId: "11111111-1111-4111-8111-111111111111" },
    activeOutletId: "11111111-1111-4111-8111-111111111111",
    outletUnavailable: mockOutletUnavailable,
  }),
}));

jest.mock("@/src/providers/SyncProvider", () => ({
  useSync: () => ({ online: mockOnline }),
}));

const mockRuntime = {
  db: {},
  endpoints: { orderDetail: (...args: unknown[]) => mockOrderDetail(...args) },
};

jest.mock("@/src/providers/runtime", () => ({
  getRuntime: () => mockRuntime,
}));

jest.mock("@/src/db/repository", () => ({
  listCustomers: (...args: unknown[]) => mockListCustomers(...args),
  getCachedOrder: (...args: unknown[]) => mockGetCachedOrder(...args),
  cacheOrderDetail: (...args: unknown[]) => mockCacheOrderDetail(...args),
}));

const longCustomerName = "Budi Santoso Kusumawardhana Prasetyo Wijayakusuma Hidayatullah";
const longLineName =
  "Kampas rem depan premium dengan sensor keausan dan paket pemasangan lengkap";

const detail = {
  id: ORDER_ID,
  orderNumber: "INV/2026/000042",
  kind: "SALE",
  status: "PAID",
  outletId: TEST_OUTLET,
  outletName: "Outlet Pusat",
  createdByName: "Dewi",
  customer: { id: CUSTOMER_ID, name: longCustomerName },
  vehicle: { id: VEHICLE_ID, plate: "B1234XYZ", brand: "Honda", model: "Beat" },
  technician: { id: "tech-1", name: "Rahmat" },
  odometer: 24500,
  notes: null,
  taxRate: 11,
  subtotal: "900000000000",
  discountTotal: "0",
  discountPercent: null,
  discountAmount: null,
  taxTotal: "99999999999",
  total: "999999999999",
  paidTotal: "500000000000",
  balanceDue: "499999999999",
  changeTotal: "0",
  voidReason: null,
  voidedAt: null,
  completedAt: "2026-11-27T02:30:00.000Z",
  paidAt: "2026-11-27T02:30:00.000Z",
  createdAt: "2026-11-27T02:00:00.000Z",
  updatedAt: "2026-11-27T02:30:00.000Z",
  lines: [
    {
      id: LINE_ID,
      lineType: "PRODUCT",
      productId: null,
      serviceId: null,
      description: longLineName,
      quantity: 2,
      unitPrice: "450000000000",
      discountPercent: null,
      discountAmount: "0",
      taxAmount: "99000000000",
      lineTotal: "900000000000",
      technicianId: null,
      technicianName: null,
    },
  ],
  payments: [
    {
      id: PAYMENT_ID,
      method: "CASH",
      amount: "500000000000",
      changeAmount: "0",
      referenceNote: "TRX-001",
      receivedAt: "2026-11-27T02:30:00.000Z",
      createdByName: "Dewi",
    },
  ],
  refunds: [],
  timeline: [],
  permissions: {
    canEditLines: false,
    canEditHeader: false,
    canIssueEstimate: false,
    canApprove: false,
    canRevertEstimate: false,
    canStartWork: false,
    canComplete: false,
    canRecordPayment: false,
    canCorrectPayment: false,
    canVoid: false,
    canPrintReceipt: false,
    canPrintEstimate: false,
  },
  settings: {
    paperWidth: 58,
    taxRate: 11,
    cashierDiscountCapPercent: 0,
    voidReasonMinLength: 10,
  },
  receiptAvailable: false,
  printCount: 0,
};

const summary = {
  id: ORDER_ID,
  orderNumber: "INV/2026/000042",
  kind: "SALE",
  status: "PAID",
  outletId: TEST_OUTLET,
  outletName: "Outlet Pusat",
  customerName: "Budi",
  vehiclePlate: "B1234XYZ",
  technicianName: null,
  lineCount: 2,
  total: "277500",
  paidTotal: "277500",
  balanceDue: "0",
  createdAt: "2026-11-27T02:00:00.000Z",
};

const customers = [
  {
    id: CUSTOMER_ID,
    name: longCustomerName,
    phoneMasked: "0812••••7890",
    vehicleCount: 3,
    updatedAt: "2026-11-27T02:00:00.000Z",
  },
];

function wrap(children: ReactNode) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 360, height: 820 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <ThemeProvider mode="light">{children}</ThemeProvider>
    </SafeAreaProvider>
  );
}

beforeEach(() => {
  mockBack.mockClear();
  mockPush.mockClear();
  mockReplace.mockClear();
  mockListCustomers.mockReset();
  mockGetCachedOrder.mockReset();
  mockCacheOrderDetail.mockReset();
  mockOrderDetail.mockReset();
  mockCacheOrderDetail.mockResolvedValue(undefined);
  mockOnline = true;
  mockOutletUnavailable = false;
});

describe("pesanan detail (Meja v6)", () => {
  it("renders the cached order through the Meja rows without clipping a 12-digit total", async () => {
    mockGetCachedOrder.mockResolvedValue(detail);
    mockOrderDetail.mockResolvedValue(detail);
    await render(wrap(<PesananDetailScreen />));

    expect(await screen.findByText("Subtotal")).toBeOnTheScreen();
    expect(screen.getByText("Rp 999.999.999.999")).toBeOnTheScreen();
    expect(screen.getByText("Rp 499.999.999.999")).toBeOnTheScreen();
    expect(screen.getAllByText("Rp 500.000.000.000")).toHaveLength(2);
    expect(screen.getByText(new RegExp(longCustomerName))).toBeOnTheScreen();
    expect(screen.getByText("B1234XYZ")).toBeOnTheScreen();
    expect(screen.getByText("Honda Beat")).toBeOnTheScreen();
    expect(screen.getByText("Mekanik: Rahmat")).toBeOnTheScreen();
    expect(screen.getByText(longLineName)).toBeOnTheScreen();
    expect(screen.getByText("2 × Rp 450.000.000.000")).toBeOnTheScreen();
    expect(screen.getByText("Tunai")).toBeOnTheScreen();
    expect(screen.getByText("Ref: TRX-001")).toBeOnTheScreen();
    expect(mockOrderDetail).toHaveBeenCalledWith(ORDER_ID);
  });

  it("shows a skeleton only while the first online read has no cache", async () => {
    mockGetCachedOrder.mockResolvedValue(null);
    let resolveDetail: ((value: typeof detail) => void) | undefined;
    mockOrderDetail.mockImplementation(
      () => new Promise<typeof detail>((resolve) => { resolveDetail = resolve; }),
    );
    await render(wrap(<PesananDetailScreen />));
    expect(await screen.findByLabelText("Memuat detail pesanan…")).toBeOnTheScreen();
    expect(screen.queryByText("Detail belum tersedia")).toBeNull();

    await act(async () => {
      resolveDetail?.(detail);
    });
    expect(await screen.findByText("Rp 999.999.999.999")).toBeOnTheScreen();
    expect(screen.queryByLabelText("Memuat detail pesanan…")).toBeNull();
  });

  it("keeps the cached body and names a stale refresh", async () => {
    mockGetCachedOrder.mockResolvedValue(detail);
    mockOrderDetail.mockRejectedValue(new Error("network down"));
    await render(wrap(<PesananDetailScreen />));

    expect(
      await screen.findByText(
        "Detail terbaru tidak dapat dimuat. Menampilkan data tersimpan.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText("Rp 999.999.999.999")).toBeOnTheScreen();
  });

  it("offers a retry when the first online read fails", async () => {
    mockGetCachedOrder.mockResolvedValue(null);
    mockOrderDetail.mockRejectedValue(new Error("network down"));
    await render(wrap(<PesananDetailScreen />));

    expect(
      await screen.findByText("Detail pesanan gagal dimuat. Periksa koneksi lalu coba lagi."),
    ).toBeOnTheScreen();
    const retry = await screen.findByRole("button", { name: "Muat ulang" });
    await fireEvent.press(retry);
    expect(mockReplace).toHaveBeenCalledWith(`/pesanan/${ORDER_ID}`);
  });

  it("shows the offline notice and the honest empty state without a cache", async () => {
    mockOnline = false;
    mockGetCachedOrder.mockResolvedValue(null);
    await render(wrap(<PesananDetailScreen />));

    expect(
      screen.getByText("Anda offline. Detail ini berasal dari data yang terakhir dimuat."),
    ).toBeOnTheScreen();
    expect(await screen.findByText("Detail belum tersedia")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Muat ulang" })).toBeNull();
    expect(mockOrderDetail).not.toHaveBeenCalled();
  });

  it("falls back to the cached list summary when the detail payload is absent", async () => {
    mockOnline = false;
    mockGetCachedOrder.mockResolvedValue(summary);
    await render(wrap(<PesananDetailScreen />));

    expect(await screen.findByText("Detail lengkap memerlukan koneksi. Data ringkas di atas berasal dari daftar terakhir.")).toBeOnTheScreen();
    expect(screen.getByText("Budi")).toBeOnTheScreen();
    expect(screen.getByText("B1234XYZ")).toBeOnTheScreen();
    expect(screen.getAllByText("Rp 277.500")).toHaveLength(2);
    expect(screen.queryByText("Detail belum tersedia")).toBeNull();
  });

  it("keeps the cached summary visible while a fresh online read is in flight", async () => {
    mockGetCachedOrder.mockResolvedValue(summary);
    mockOrderDetail.mockImplementation(() => new Promise(() => undefined));
    await render(wrap(<PesananDetailScreen />));

    expect(await screen.findByText("Budi")).toBeOnTheScreen();
    expect(screen.getByText("B1234XYZ")).toBeOnTheScreen();
    expect(screen.getAllByText("Rp 277.500")).toHaveLength(2);
    expect(screen.queryByLabelText("Memuat detail pesanan…")).toBeNull();
  });

  it("keeps the cached summary and names the stale refresh when the online read fails", async () => {
    mockGetCachedOrder.mockResolvedValue(summary);
    mockOrderDetail.mockRejectedValue(new Error("network down"));
    await render(wrap(<PesananDetailScreen />));

    expect(
      await screen.findByText("Detail terbaru tidak dapat dimuat. Menampilkan data tersimpan."),
    ).toBeOnTheScreen();
    expect(screen.getByText("Budi")).toBeOnTheScreen();
    expect(screen.getByText("B1234XYZ")).toBeOnTheScreen();
    expect(screen.getAllByText("Rp 277.500")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Muat ulang" })).toBeOnTheScreen();
    expect(screen.queryByText("Detail pesanan gagal dimuat. Periksa koneksi lalu coba lagi.")).toBeNull();
  });

  it("renders an order without a customer, vehicle, or technician", async () => {
    mockGetCachedOrder.mockResolvedValue({
      ...detail,
      customer: null,
      vehicle: null,
      technician: null,
      payments: [],
    });
    mockOrderDetail.mockResolvedValue({
      ...detail,
      customer: null,
      vehicle: null,
      technician: null,
      payments: [],
    });
    await render(wrap(<PesananDetailScreen />));

    expect(await screen.findByText("Pelanggan umum")).toBeOnTheScreen();
    expect(await screen.findByText("Belum ada pembayaran")).toBeOnTheScreen();
    expect(screen.getByText("Transaksi ini belum menerima pembayaran.")).toBeOnTheScreen();
    expect(screen.queryByText(/Mekanik:/)).toBeNull();
  });
});

describe("pelanggan index (Meja v6)", () => {
  it("shows a skeleton, then the masked phone and vehicle count only", async () => {
    let resolveList: ((value: typeof customers) => void) | undefined;
    mockListCustomers.mockImplementation(
      () => new Promise<typeof customers>((resolve) => { resolveList = resolve; }),
    );
    await render(wrap(<PelangganScreen />));
    expect(screen.getByLabelText("Memuat pelanggan…")).toBeOnTheScreen();

    await act(async () => {
      resolveList?.(customers);
    });
    expect(await screen.findByText(longCustomerName)).toBeOnTheScreen();
    expect(screen.getByText("0812••••7890 · 3 kendaraan")).toBeOnTheScreen();
    expect(mockListCustomers).toHaveBeenLastCalledWith({}, TEST_OUTLET, "");
  });

  it("searches through the outlet-scoped read and clears a no-result query", async () => {
    mockListCustomers.mockResolvedValue([]);
    await render(wrap(<PelangganScreen />));
    expect(await screen.findByText("Belum ada pelanggan tersimpan")).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText("Cari pelanggan"), "Sari");
    await waitFor(() =>
      expect(mockListCustomers).toHaveBeenLastCalledWith({}, TEST_OUTLET, "Sari"),
    );
    expect(await screen.findByText("Tidak ditemukan")).toBeOnTheScreen();
    expect(
      screen.getByText('Tidak ada pelanggan yang cocok dengan "Sari". Coba kata lain.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText("Belum ada pelanggan tersimpan")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "Hapus pencarian" }));
    expect(screen.getByLabelText("Cari pelanggan")).toHaveDisplayValue("");
  });

  it("names a read failure and recovers through the retry action", async () => {
    mockListCustomers.mockRejectedValueOnce(new Error("sqlite busy"));
    mockListCustomers.mockResolvedValueOnce(customers);
    await render(wrap(<PelangganScreen />));

    expect(
      await screen.findByText("Daftar pelanggan tidak dapat dibaca dari perangkat."),
    ).toBeOnTheScreen();
    expect(screen.queryByText("Belum ada pelanggan tersimpan")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "Coba lagi" }));
    expect(await screen.findByText(longCustomerName)).toBeOnTheScreen();
  });

  it("does not claim an empty list when the active outlet is unavailable", async () => {
    mockOutletUnavailable = true;
    await render(wrap(<PelangganScreen />));

    expect(screen.getByText("Outlet aktif tidak tersedia")).toBeOnTheScreen();
    expect(screen.queryByText("Belum ada pelanggan tersimpan")).toBeNull();
    expect(mockListCustomers).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText("Pilih outlet di Lainnya"));
    expect(mockPush).toHaveBeenCalledWith("/lainnya");
  });

  it("labels the cached list while offline and keeps the search usable", async () => {
    mockOnline = false;
    mockListCustomers.mockResolvedValue(customers);
    await render(wrap(<PelangganScreen />));

    expect(
      screen.getByText(
        "Menampilkan pelanggan tersimpan. Pelanggan baru didaftarkan lewat aplikasi web.",
      ),
    ).toBeOnTheScreen();
    expect(await screen.findByLabelText("Cari pelanggan")).toBeOnTheScreen();
    expect(screen.getByText("0812••••7890 · 3 kendaraan")).toBeOnTheScreen();
  });
});

describe("Meja notice primitive", () => {
  it("keeps the title and message visible", async () => {
    await render(
      wrap(
        <Notice
          tone="danger"
          title="Outlet aktif tidak tersedia"
          message="Daftar pelanggan tidak dimuat."
        />,
      ),
    );
    expect(screen.getByText("Outlet aktif tidak tersedia")).toBeOnTheScreen();
    expect(screen.getByText("Daftar pelanggan tidak dimuat.")).toBeOnTheScreen();
  });
});
