import { PortalHost } from "@rn-primitives/portal";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { Dimensions, StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ThemeProvider } from "@/src/theme/ThemeProvider";
import BayarScreen from "@/app/jual/bayar";

/**
 * D5 regression (STATUS §7.47/§7.48): at 360 × 820 dp and Android font scale
 * 1.15 the payment body overflowed: the fourth keypad row was cut and
 * `Hapus semua` sat below the fold with no cue. The fix keeps the keypad and
 * `Hapus semua` pinned above the action bar above scale 1.0, scrolls the
 * tender/method/reference details in their own region, and shows a cue when
 * that region overflows. RNTL has no layout engine, so the pixel fit is
 * verified on the Infinix X6882; this test guards the layout contract, the
 * pinned geometry, the visible cue, and the unchanged 56 dp keys.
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

async function setFontScale(fontScale: number) {
  const window = { width: 360, height: 820, scale: 3, fontScale };
  await act(async () => {
    Dimensions.set({ window, screen: window });
  });
}

function flattenedStyle(node: { props: Record<string, unknown> }) {
  const style = node.props.style as Parameters<typeof StyleSheet.flatten>[0];
  return StyleSheet.flatten(style) as Record<string, number | string | undefined>;
}

function detailsStyle() {
  return StyleSheet.flatten(
    screen.getByTestId("payment-details").props.contentContainerStyle,
  ) as { paddingTop?: number; paddingBottom?: number; gap?: number };
}

function screenBodyStyle() {
  const scrolls = screen.root!.queryAll((node) => node.type === "RCTScrollView");
  expect(scrolls).toHaveLength(1);
  return StyleSheet.flatten(scrolls[0]!.props.contentContainerStyle) as {
    paddingTop?: number;
    paddingBottom?: number;
    gap?: number;
  };
}

async function overflowDetails() {
  const details = screen.getByTestId("payment-details");
  await fireEvent(details, "layout", {
    nativeEvent: { layout: { height: 120, width: 328, x: 0, y: 0 } },
  });
  await fireEvent(details, "contentSizeChange", 328, 400);
}

function expectKeypadAtFullSize() {
  for (const label of [
    "1",
    "2",
    "3",
    "4",
    "5",
    "6",
    "7",
    "8",
    "9",
    "0",
    "Tiga nol",
    "Hapus satu angka",
  ]) {
    expect(screen.getByLabelText(label)).toBeOnTheScreen();
  }
  expect(flattenedStyle(screen.getByLabelText("1")).minHeight).toBe(56);
  expect(flattenedStyle(screen.getByLabelText("Hapus semua angka")).minHeight).toBe(48);
}

describe("payment screen at 360 × 820 dp and font scale 1.15 (D5)", () => {
  afterEach(async () => {
    await setFontScale(1);
  });

  it("pins the keypad and keeps the quick amounts on one row at 1.15", async () => {
    await setFontScale(1.15);
    await render(wrap(<BayarScreen />));

    const body = detailsStyle();
    expect(body.paddingTop).toBe(4);
    expect(body.paddingBottom).toBe(4);
    expect(body.gap).toBe(4);

    expect(screen.getByTestId("payment-keypad")).toBeOnTheScreen();
    expectKeypadAtFullSize();

    // Keys keep their approved 56 dp target; the fix may not shrink them.
    // The three quick amounts stay on one row as equal, fitted columns.
    const quickRow = flattenedStyle(screen.getByTestId("quick-amounts"));
    expect(quickRow.gap).toBe(4);
    for (const label of ["Uang pas", "Rp 50.000", "Rp 100.000"]) {
      const chip = flattenedStyle(screen.getByLabelText(label));
      expect(chip.paddingHorizontal).toBe(8);
      expect(chip.flex).toBe(1);
    }
    const moneyLabel = screen.getByText("Rp 100.000");
    expect(moneyLabel.props.numberOfLines).toBe(1);
    expect(moneyLabel.props.adjustsFontSizeToFit).toBe(true);

    expect(flattenedStyle(screen.getByRole("radio", { name: "Tunai" })).minHeight).toBe(56);
  });

  it("shows a visible cue when the detail region overflows", async () => {
    await setFontScale(1.15);
    await render(wrap(<BayarScreen />));

    expect(screen.queryByText("Geser detail pembayaran untuk metode dan nominal.")).toBeNull();
    await overflowDetails();
    expect(
      screen.getByText("Geser detail pembayaran untuk metode dan nominal."),
    ).toBeOnTheScreen();
  });

  it("clears the cue when the details fit again", async () => {
    await setFontScale(1.15);
    await render(wrap(<BayarScreen />));
    const details = screen.getByTestId("payment-details");
    const cue = "Geser detail pembayaran untuk metode dan nominal.";

    await fireEvent(details, "layout", {
      nativeEvent: { layout: { height: 130, width: 328, x: 0, y: 0 } },
    });
    await fireEvent(details, "contentSizeChange", 328, 222);
    expect(screen.getByText(cue)).toBeOnTheScreen();

    // The cue shrinks the region; the unshrunk viewport stays the reference.
    await fireEvent(details, "layout", {
      nativeEvent: { layout: { height: 108, width: 328, x: 0, y: 0 } },
    });
    await fireEvent(details, "contentSizeChange", 328, 130);
    expect(screen.queryByText(cue)).toBeNull();
  });

  it("keeps the keypad visible when Transfer reveals the reference field", async () => {
    await setFontScale(1.15);
    await render(wrap(<BayarScreen />));

    await fireEvent.press(screen.getByRole("radio", { name: "Transfer" }));
    expect(screen.getByText("Referensi pembayaran")).toBeOnTheScreen();
    expect(screen.getByTestId("payment-keypad")).toBeOnTheScreen();
    expectKeypadAtFullSize();

    await overflowDetails();
    expect(
      screen.getByText("Geser detail pembayaran untuk metode dan nominal."),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("payment-keypad")).toBeOnTheScreen();
  });

  it("keeps the approved single-scroll body at font scale 1.0", async () => {
    await setFontScale(1.0);
    await render(wrap(<BayarScreen />));

    const body = screenBodyStyle();
    expect(body.paddingTop).toBe(8);
    expect(body.paddingBottom).toBe(8);
    expect(body.gap).toBe(8);
    expect(screen.queryByTestId("payment-keypad")).toBeNull();

    for (const label of ["Uang pas", "Rp 50.000", "Rp 100.000"]) {
      const chip = flattenedStyle(screen.getByLabelText(label));
      expect(chip.paddingHorizontal).toBe(12);
      expect(chip.flex).toBeUndefined();
    }
    expectKeypadAtFullSize();
  });

  it("keeps tender, apply, and Bayar behavior at 1.15", async () => {
    await setFontScale(1.15);
    await render(wrap(<BayarScreen />));
    const actionBar = screen.getByTestId("payment-action-bar");

    await fireEvent.press(screen.getByRole("button", { name: "Uang pas" }));
    await fireEvent.press(
      within(actionBar).getByRole("button", { name: "Tambahkan pembayaran" }),
    );

    expect(screen.getByTestId("received-amount")).toHaveTextContent("Rp 277.500");
    expect(screen.getByTestId("change-amount")).toHaveTextContent("Rp 0");
    expect(screen.getByRole("button", { name: "Bayar Rp 277.500" })).toBeEnabled();
  });
});
