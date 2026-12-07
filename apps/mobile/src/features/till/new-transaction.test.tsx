import { fireEvent, render, screen } from "@testing-library/react-native";
import { NewTransactionScreen } from "@/features/till/new-transaction";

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
  useAuth: () => ({ client: {}, token: "test-token" }),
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
  useMechanics: () => ({ isPending: false, isError: false, data: { data: [] } }),
}));

async function selectCustomer() {
  await fireEvent.press(screen.getByText(mockCustomer.name));
}

async function selectVehicle(plateNumber: string) {
  await fireEvent.press(screen.getByText(plateNumber));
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
});
