import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { OverlayProvider } from "@gluestack-ui/core/overlay/creator";
import { NewTransactionScreen } from "@/features/till/new-transaction";

jest.mock("expo-crypto", () => ({ randomUUID: () => "1f2a3b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b" }));

const mockClient = { createTransaction: jest.fn() };

jest.mock("expo-router", () => ({
  router: { back: jest.fn(), replace: jest.fn(), push: jest.fn() },
}));

const mockOutlet = {
  id: "outlet-1",
  code: "JKT",
  name: "Demo Jakarta",
  taxRate: "11.00",
  taxInclusive: false,
  isActive: true,
};

const mockCustomer = {
  id: "customer-1",
  outletId: mockOutlet.id,
  name: "Budi Santoso",
  phone: "081200000000",
  email: null,
  address: null,
  createdAt: "2026-12-07T07:30:00.000Z",
  updatedAt: "2026-12-07T07:30:00.000Z",
};

const mockVehicleWithOdometer = {
  id: "vehicle-1",
  outletId: mockOutlet.id,
  customerId: mockCustomer.id,
  plateNumber: "B 1111 AA",
  make: "Toyota",
  model: "Avanza",
  modelYear: 2020,
  color: null,
  vin: null,
  lastOdometer: 12345,
  customer: { id: mockCustomer.id, name: mockCustomer.name },
  createdAt: "2026-12-07T07:30:00.000Z",
  updatedAt: "2026-12-07T07:30:00.000Z",
};

const mockVehicleWithoutOdometer = {
  ...mockVehicleWithOdometer,
  id: "vehicle-2",
  plateNumber: "B 2222 BB",
  lastOdometer: null,
};

jest.mock("@/features/outlet/outlet-context", () => ({
  useOutlet: () => ({ outlet: mockOutlet, retryCapability: jest.fn() }),
}));

jest.mock("@/features/auth/session", () => ({
  useAuth: () => ({ client: mockClient, token: "test-token" }),
}));

jest.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ setQueryData: jest.fn(), invalidateQueries: jest.fn() }),
}));

jest.mock("@/features/till/queries", () => ({
  useOutletDetail: () => ({ data: mockOutlet }),
  useCustomers: () => ({
    isPending: false,
    isError: false,
    data: { data: [mockCustomer], nextCursor: null },
  }),
  useVehicles: () => ({
    isPending: false,
    isError: false,
    data: { data: [mockVehicleWithOdometer, mockVehicleWithoutOdometer], nextCursor: null },
  }),
  useStock: () => ({ isPending: false, isError: false, data: { data: [], nextCursor: null } }),
  useMechanics: () => ({ isPending: false, isError: false, data: [] }),
}));

async function selectCustomer() {
  await fireEvent.press(screen.getByText(mockCustomer.name));
}

async function selectVehicle(plateNumber: string) {
  await fireEvent.press(screen.getByText(plateNumber));
}

async function addLabourLine() {
  await fireEvent.press(screen.getByRole("button", { name: "Jasa" }));
  const description = await screen.findByPlaceholderText("Deskripsi jasa");
  await fireEvent.changeText(description, "Ganti oli");
  await fireEvent.changeText(screen.getByPlaceholderText("Harga satuan"), "150000");
  await fireEvent.press(screen.getByText("Tambah"));
}

async function renderComposeStep() {
  await render(
    <OverlayProvider>
      <NewTransactionScreen />
    </OverlayProvider>,
  );
  await selectCustomer();
  await selectVehicle(mockVehicleWithOdometer.plateNumber);
  await addLabourLine();
}

describe("NewTransactionScreen draft carryover", () => {
  it("clears notes and odometer when the customer changes", async () => {
    await render(<NewTransactionScreen />);

    await selectCustomer();
    await selectVehicle(mockVehicleWithOdometer.plateNumber);

    expect(screen.getByPlaceholderText("Odometer (km)")).toHaveProp("value", "12345");
    await fireEvent.changeText(screen.getByPlaceholderText("Odometer (km)"), "999");
    await fireEvent.changeText(
      screen.getByPlaceholderText("Catatan (opsional)"),
      "Catatan Pelanggan A",
    );

    await fireEvent.press(screen.getByText("Ganti pelanggan"));
    await selectCustomer();
    await selectVehicle(mockVehicleWithoutOdometer.plateNumber);

    expect(screen.getByPlaceholderText("Odometer (km)")).toHaveProp("value", "");
    expect(screen.getByPlaceholderText("Catatan (opsional)")).toHaveProp("value", "");
  });

  it("replaces the odometer with the selected vehicle's last value, including empty", async () => {
    await render(<NewTransactionScreen />);

    await selectCustomer();
    await selectVehicle(mockVehicleWithOdometer.plateNumber);
    await fireEvent.changeText(screen.getByPlaceholderText("Odometer (km)"), "999");
    await fireEvent.press(screen.getByText("Ganti pelanggan"));

    await selectCustomer();
    await selectVehicle(mockVehicleWithoutOdometer.plateNumber);

    expect(screen.getByPlaceholderText("Odometer (km)")).toHaveProp("value", "");
  });

  it("requires confirmation and cancels without saving", async () => {
    mockClient.createTransaction.mockClear();
    await renderComposeStep();

    await fireEvent.press(screen.getByText("Simpan Transaksi"));
    expect(
      await screen.findByText("Transaksi final tidak dapat diubah. Simpan?"),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Batal"));
    await waitFor(() =>
      expect(screen.queryByText("Transaksi final tidak dapat diubah. Simpan?")).toBeNull(),
    );
    expect(mockClient.createTransaction).not.toHaveBeenCalled();
  });

  it("saves once after the confirmation is accepted", async () => {
    mockClient.createTransaction.mockClear();
    mockClient.createTransaction.mockResolvedValueOnce({ id: "transaction-1" });
    await renderComposeStep();

    await fireEvent.press(screen.getByText("Simpan Transaksi"));
    expect(
      await screen.findByText("Transaksi final tidak dapat diubah. Simpan?"),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Simpan"));
    await waitFor(() => expect(mockClient.createTransaction).toHaveBeenCalledTimes(1));
  });
});
