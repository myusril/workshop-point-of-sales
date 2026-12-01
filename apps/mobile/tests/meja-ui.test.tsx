import { PortalHost } from "@rn-primitives/portal";
import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { Text } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ThemeProvider } from "@/src/theme/ThemeProvider";
import { AppTabBar } from "@/src/ui/tab-bar";
import { Money, ProductTile, Sheet, SummaryStrip } from "@/src/ui";

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
  usePathname: () => "/",
}));

function wrap(children: ReactNode) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <ThemeProvider mode="light">
        {children}
        <PortalHost />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

describe("Meja v6 primitives", () => {
  it("renders an unknown amount as an em dash, never Rp 0", async () => {
    await render(wrap(<Money value={null} hero />));
    expect(screen.getByLabelText("Nilai tidak tersedia")).toHaveTextContent("—");
  });

  it("disables a zero-stock tile and explains why", async () => {
    const onAdd = jest.fn();
    await render(
      wrap(
        <ProductTile
          item={{
            id: "p1",
            name: "Kampas rem depan",
            code: "BRK-1042",
            meta: "Stok 0",
            price: 185000n,
            disabled: true,
            disabledReason: "Stok habis",
          }}
          onAdd={onAdd}
        />,
      ),
    );
    expect(screen.getByText("Stok habis")).toBeOnTheScreen();
    fireEvent.press(screen.getByRole("button", { name: /Kampas rem depan/ }));
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("keeps a missing summary value as a dash and labels every item", async () => {
    await render(
      wrap(
        <SummaryStrip
          items={[
            { key: "sales", label: "Penjualan", value: null },
            { key: "orders", label: "Transaksi", value: "0" },
          ]}
        />,
      ),
    );
    expect(screen.getByLabelText("Penjualan: tidak tersedia")).toBeOnTheScreen();
    expect(screen.getByText("Transaksi")).toBeOnTheScreen();
    expect(screen.getByText("0")).toBeOnTheScreen();
  });

  it("routes the center Jual action through navigateToTab", async () => {
    const navigateToTab = jest.fn();
    await render(
      wrap(
        <AppTabBar
          mode="bottom"
          state={{
            index: 0,
            routes: [
              { key: "k-beranda", name: "index" },
              { key: "k-pesanan", name: "pesanan" },
              { key: "k-jual", name: "jual" },
              { key: "k-stok", name: "stok" },
              { key: "k-lainnya", name: "lainnya" },
            ],
          }}
          descriptors={{
            "k-beranda": { options: { title: "Beranda" } },
            "k-pesanan": { options: { title: "Pesanan" } },
            "k-jual": { options: { title: "Jual" } },
            "k-stok": { options: { title: "Stok" } },
            "k-lainnya": { options: { title: "Lainnya" } },
          }}
          navigateToTab={navigateToTab}
          insets={{ bottom: 0, top: 0 }}
        />,
      ),
    );
    fireEvent.press(screen.getByRole("tab", { name: "Jual" }));
    expect(navigateToTab).toHaveBeenCalledWith("k-jual");
  });

  it("opens the cart sheet and reports a close request", async () => {
    const onClose = jest.fn();
    await render(
      wrap(
        <Sheet visible onClose={onClose} title="Keranjang">
          <Text>Kampas rem depan</Text>
        </Sheet>,
      ),
    );
    expect(screen.getByText("Keranjang")).toBeOnTheScreen();
    fireEvent.press(screen.getByRole("button", { name: "Tutup" }));
    expect(onClose).toHaveBeenCalled();
  });
});
