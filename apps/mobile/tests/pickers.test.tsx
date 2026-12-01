import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import PilihKendaraanScreen from "@/app/pilih-kendaraan";
import PilihPelangganScreen from "@/app/pilih-pelanggan";
import { ThemeProvider } from "@/src/theme/ThemeProvider";

const TEST_OUTLET = "11111111-1111-4111-8111-111111111111";
const mockBack = jest.fn();
const mockPush = jest.fn();
const mockListCustomers = jest.fn();
const mockListVehicles = jest.fn();
const mockSetCustomer = jest.fn();
const mockSetVehicle = jest.fn();

let mockCustomer: { id: string; name: string } | null = null;
let mockVehicle: { id: string; plate: string; brand: string; model: string } | null = null;
let mockActiveOutletId: string | null = TEST_OUTLET;
let mockOutletUnavailable = false;
let mockOnline = true;

jest.mock("expo-router", () => ({
  useRouter: () => ({ back: mockBack, push: mockPush, replace: jest.fn() }),
}));

jest.mock("@/src/providers/AuthProvider", () => ({
  useAuth: () => ({
    session: { activeOutletId: mockActiveOutletId },
    activeOutletId: mockActiveOutletId,
    outletUnavailable: mockOutletUnavailable,
  }),
}));

jest.mock("@/src/providers/SaleProvider", () => ({
  useSale: () => ({
    customer: mockCustomer,
    vehicle: mockVehicle,
    setCustomer: mockSetCustomer,
    setVehicle: mockSetVehicle,
  }),
}));

jest.mock("@/src/providers/SyncProvider", () => ({
  useSync: () => ({ online: mockOnline }),
}));

const mockRuntime = { db: {} };

jest.mock("@/src/providers/runtime", () => ({
  getRuntime: () => mockRuntime,
}));

jest.mock("@/src/db/repository", () => ({
  listCustomers: (...args: unknown[]) => mockListCustomers(...args),
  listVehicles: (...args: unknown[]) => mockListVehicles(...args),
}));

const customers = [
  {
    id: "customer-1",
    name: "Budi",
    phoneMasked: "0812••••1234",
    vehicleCount: 2,
    updatedAt: "2026-11-27T02:00:00.000Z",
  },
];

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
];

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

describe("pilih pelanggan (Meja v6)", () => {
  beforeEach(() => {
    mockBack.mockClear();
    mockPush.mockClear();
    mockSetCustomer.mockClear();
    mockSetVehicle.mockClear();
    mockListCustomers.mockReset();
    mockCustomer = null;
    mockVehicle = null;
    mockActiveOutletId = TEST_OUTLET;
    mockOutletUnavailable = false;
    mockOnline = true;
  });

  it("shows a skeleton, then only the masked phone and the vehicle count", async () => {
    let resolveList: ((value: typeof customers) => void) | undefined;
    mockListCustomers.mockImplementation(
      () => new Promise<typeof customers>((resolve) => { resolveList = resolve; }),
    );
    await render(wrap(<PilihPelangganScreen />));
    expect(screen.getByLabelText("Memuat pelanggan…")).toBeOnTheScreen();

    await act(async () => {
      resolveList?.(customers);
    });
    expect(await screen.findByLabelText("Pilih Budi, 0812••••1234")).toBeOnTheScreen();
    expect(screen.getByText("0812••••1234 · 2 kendaraan")).toBeOnTheScreen();
    expect(screen.queryByText(/\+62812/)).toBeNull();
  });

  it("selects the customer and returns to the sale", async () => {
    mockListCustomers.mockResolvedValue(customers);
    await render(wrap(<PilihPelangganScreen />));
    await fireEvent.press(await screen.findByLabelText("Pilih Budi, 0812••••1234"));

    expect(mockSetCustomer).toHaveBeenCalledWith({ id: "customer-1", name: "Budi" });
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(mockListCustomers).toHaveBeenLastCalledWith({}, TEST_OUTLET, "");
  });

  it("marks the active customer and still allows choosing the general customer", async () => {
    mockCustomer = { id: "customer-1", name: "Budi" };
    mockListCustomers.mockResolvedValue(customers);
    await render(wrap(<PilihPelangganScreen />));
    expect(await screen.findByLabelText("Pilih Budi, 0812••••1234")).toBeSelected();

    await fireEvent.press(screen.getByLabelText("Gunakan pelanggan umum"));
    expect(mockSetCustomer).toHaveBeenCalledWith(null);
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it("shows an empty result and a read failure as different states", async () => {
    mockListCustomers.mockResolvedValueOnce([]);
    await render(wrap(<PilihPelangganScreen />));
    expect(await screen.findByText("Belum ada pelanggan")).toBeOnTheScreen();
  });

  it("distinguishes a no-result search from a genuinely empty cache", async () => {
    mockListCustomers.mockResolvedValue([]);
    await render(wrap(<PilihPelangganScreen />));
    expect(await screen.findByText("Belum ada pelanggan")).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText("Cari pelanggan"), "tidak ada");
    expect(await screen.findByText("Tidak ditemukan")).toBeOnTheScreen();
    expect(screen.queryByText("Belum ada pelanggan")).toBeNull();
    expect(
      screen.getByText('Tidak ada pelanggan yang cocok dengan "tidak ada". Coba kata lain.'),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Hapus pencarian" }));
    expect(screen.getByLabelText("Cari pelanggan")).toHaveDisplayValue("");
  });

  it("labels a cached search while offline", async () => {
    mockOnline = false;
    mockListCustomers.mockResolvedValue(customers);
    await render(wrap(<PilihPelangganScreen />));
    expect(
      screen.getByText("Mencari dari data tersimpan di perangkat. Data terbaru memerlukan koneksi."),
    ).toBeOnTheScreen();
  });

  it("names an outlet-less read instead of claiming there are no customers", async () => {
    mockOutletUnavailable = true;
    await render(wrap(<PilihPelangganScreen />));
    expect(screen.getByText("Outlet aktif tidak tersedia")).toBeOnTheScreen();
    expect(screen.queryByText("Belum ada pelanggan")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Pilih outlet di Lainnya"));
    expect(mockPush).toHaveBeenCalledWith("/lainnya");
  });

  it("offers a retry when the cached customer read fails", async () => {
    mockListCustomers
      .mockRejectedValueOnce(new Error("sqlite busy"))
      .mockResolvedValueOnce(customers);
    await render(wrap(<PilihPelangganScreen />));
    expect(
      await screen.findByText("Daftar pelanggan tidak dapat dibaca dari perangkat."),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Coba lagi" }));
    expect(await screen.findByLabelText("Pilih Budi, 0812••••1234")).toBeOnTheScreen();
    await waitFor(() => expect(mockListCustomers).toHaveBeenLastCalledWith({}, TEST_OUTLET, ""));
  });
});

describe("pilih kendaraan (Meja v6)", () => {
  beforeEach(() => {
    mockBack.mockClear();
    mockPush.mockClear();
    mockSetCustomer.mockClear();
    mockSetVehicle.mockClear();
    mockListVehicles.mockReset();
    mockCustomer = null;
    mockVehicle = null;
    mockActiveOutletId = TEST_OUTLET;
    mockOutletUnavailable = false;
    mockOnline = true;
  });

  it("selects the vehicle and its owner together", async () => {
    mockListVehicles.mockResolvedValue(vehicles);
    await render(wrap(<PilihKendaraanScreen />));
    await fireEvent.press(await screen.findByLabelText("Pilih B1234XYZ, Honda Beat"));

    expect(mockSetVehicle).toHaveBeenCalledWith({
      id: "vehicle-1",
      plate: "B1234XYZ",
      brand: "Honda",
      model: "Beat",
    });
    expect(mockSetCustomer).toHaveBeenCalledWith({ id: "customer-1", name: "Budi" });
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(mockListVehicles).toHaveBeenLastCalledWith({}, TEST_OUTLET, "");
  });

  it("marks the selected vehicle without hiding the rest of the list", async () => {
    mockVehicle = { id: "vehicle-1", plate: "B1234XYZ", brand: "Honda", model: "Beat" };
    mockListVehicles.mockResolvedValue(vehicles);
    await render(wrap(<PilihKendaraanScreen />));
    expect(await screen.findByLabelText("Pilih B1234XYZ, Honda Beat")).toBeSelected();
    expect(screen.getByText("Honda Beat · Budi")).toBeOnTheScreen();
  });

  it("clears only the vehicle through the explicit no-vehicle action", async () => {
    mockListVehicles.mockResolvedValue(vehicles);
    await render(wrap(<PilihKendaraanScreen />));
    await screen.findByLabelText("Pilih B1234XYZ, Honda Beat");

    await fireEvent.press(screen.getByLabelText("Tanpa kendaraan"));
    expect(mockSetVehicle).toHaveBeenCalledWith(null);
    expect(mockSetCustomer).not.toHaveBeenCalled();
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it("names an outlet-less read instead of claiming there are no vehicles", async () => {
    mockActiveOutletId = null;
    await render(wrap(<PilihKendaraanScreen />));
    expect(screen.getByText("Outlet aktif tidak tersedia")).toBeOnTheScreen();
    expect(screen.queryByText("Belum ada kendaraan")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Pilih outlet di Lainnya"));
    expect(mockPush).toHaveBeenCalledWith("/lainnya");
  });

  it("shows the empty and failed read states distinctly", async () => {
    mockListVehicles.mockResolvedValueOnce([]);
    const first = await render(wrap(<PilihKendaraanScreen />));
    expect(await screen.findByText("Belum ada kendaraan")).toBeOnTheScreen();
    first.unmount();

    mockListVehicles.mockRejectedValueOnce(new Error("sqlite busy"));
    await render(wrap(<PilihKendaraanScreen />));
    expect(
      await screen.findByText("Daftar kendaraan tidak dapat dibaca dari perangkat."),
    ).toBeOnTheScreen();
  });
});
