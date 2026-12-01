import { PortalHost } from "@rn-primitives/portal";
import { fireEvent, render, screen, within } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { Dimensions } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ThemeProvider } from "@/src/theme/ThemeProvider";
import BayarScreen from "@/app/jual/bayar";

/**
 * D2 regression (STATUS §7.44): at 360 dp the keypad was clipped and the
 * apply-tender control lived below the fold inside the scroll view, so a
 * cashier who tapped `Uang pas` saw `Bayar` stay disabled with no visible
 * action. The apply control must live in the pinned action bar, and the
 * limit message must clear once the value is reduced.
 */

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn() };
jest.mock("expo-router", () => ({ useRouter: () => mockRouter }));

const mockLine = {
  lineKey: "line-1",
  lineType: "PRODUCT" as const,
  catalogItemId: "22222222-2222-4222-8222-222222222222",
  description: "Kampas rem depan",
  unitPrice: 250_000n,
  quantity: 1,
  discountPercent: null,
  discountAmount: 0n,
  technicianId: null,
};

const mockPricing = {
  lines: [
    {
      gross: 250_000n,
      discountAmount: 0n,
      orderDiscountShare: 0n,
      taxableBase: 250_000n,
      taxAmount: 27_500n,
      lineTotal: 250_000n,
    },
  ],
  subtotal: 250_000n,
  lineDiscountTotal: 0n,
  orderDiscountTotal: 0n,
  discountTotal: 0n,
  taxableTotal: 250_000n,
  taxTotal: 27_500n,
  total: 277_500n,
};

const mockSale = {
  cart: { lines: [mockLine], discountPercent: null, discountAmount: 0n },
  pricing: mockPricing,
  customer: null,
  vehicle: null,
  outletName: "Outlet A",
  checkout: jest.fn(),
  addItem: jest.fn(),
  setQuantity: jest.fn(),
  removeLine: jest.fn(),
  restoreLine: jest.fn(),
  setOrderDiscountPercent: jest.fn(),
  setOrderDiscountAmount: jest.fn(),
  setCustomer: jest.fn(),
  setVehicle: jest.fn(),
  clearCart: jest.fn(),
  reloadSettings: jest.fn(),
  settings: null,
  pricingError: null,
  productSubtotal: 250_000n,
  serviceSubtotal: 0n,
  discountBlocked: false,
  discountBlockReason: null,
  canDiscount: false,
};

jest.mock("@/src/providers/SaleProvider", () => ({ useSale: () => mockSale }));

jest.mock("@/src/providers/AuthProvider", () => {
  const { testSession } = jest.requireActual("./helpers/fixtures");
  return {
    useAuth: () => ({ session: testSession(), canOverrideStock: false }),
  };
});

const mockSync = { online: true };
jest.mock("@/src/providers/SyncProvider", () => ({ useSync: () => mockSync }));

jest.mock("@/src/db/repository", () => ({
  getQueueItem: jest.fn(async () => null),
  getOutletSettings: jest.fn(async () => null),
}));

function wrap(children: ReactNode) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 360, height: 820 },
        insets: { top: 24, left: 0, right: 0, bottom: 24 },
      }}
    >
      <ThemeProvider mode="light">
        {children}
        <PortalHost />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

beforeAll(() => {
  Dimensions.set({
    window: { width: 360, height: 820, scale: 3, fontScale: 1 },
    screen: { width: 360, height: 820, scale: 3, fontScale: 1 },
  });
});

describe("payment screen at 360 dp (D2)", () => {
  it("keeps the apply-tender action in the pinned bar and enables Bayar after Uang pas", async () => {
    await render(wrap(<BayarScreen />));

    // The full keypad is part of the screen. RNTL has no layout engine, so
    // keypad geometry at 360x820 dp is device-verified; this test guards the
    // pinned apply control and the state sequence.
    for (const label of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "Tiga nol"]) {
      expect(screen.getByLabelText(label)).toBeOnTheScreen();
    }

    const actionBar = screen.getByTestId("payment-action-bar");
    expect(
      within(actionBar).getByRole("button", { name: "Masukkan jumlah" }),
    ).toBeDisabled();

    await fireEvent.press(screen.getByRole("button", { name: "Uang pas" }));
    await fireEvent.press(
      within(actionBar).getByRole("button", { name: "Tambahkan pembayaran" }),
    );

    expect(screen.getByTestId("received-amount")).toHaveTextContent("Rp 277.500");
    expect(screen.getByRole("button", { name: "Bayar Rp 277.500" })).toBeEnabled();
  });

  it("keeps the offline state visible above the fold", async () => {
    mockSync.online = false;
    await render(wrap(<BayarScreen />));
    expect(screen.getByLabelText("Status: offline")).toBeOnTheScreen();
    mockSync.online = true;
  });

  it("clears the digit-limit message once the value is reduced", async () => {
    await render(wrap(<BayarScreen />));

    for (let index = 0; index < 12; index += 1) {
      await fireEvent.press(screen.getByLabelText("1"));
    }
    await fireEvent.press(screen.getByLabelText("Tiga nol"));
    expect(screen.getByText("Maksimal 12 digit.")).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText("Hapus satu angka"));
    expect(screen.queryByText("Maksimal 12 digit.")).toBeNull();
  });
});
