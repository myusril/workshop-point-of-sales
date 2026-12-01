import { fireEvent, render, screen } from "@testing-library/react-native";

import { PrintFailureSheet } from "@/src/printing/PrintFailureSheet";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ThemeProvider } from "@/src/theme/ThemeProvider";

async function renderSheet(overrides: Partial<React.ComponentProps<typeof PrintFailureSheet>> = {}) {
  const props: React.ComponentProps<typeof PrintFailureSheet> = {
    visible: true,
    message: "Printer tidak terhubung.",
    onRetry: jest.fn(),
    onPdf: jest.fn(),
    onShare: jest.fn(),
    onClose: jest.fn(),
    ...overrides,
  };
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <ThemeProvider mode="light">
        <PrintFailureSheet {...props} />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  return props;
}

describe("print failure sheet (H5)", () => {
  it("shows the designed Bahasa copy and keeps fallbacks reachable", async () => {
    const props = await renderSheet();
    expect(screen.getByText("Printer tidak terhubung.")).toBeVisible();
    expect(screen.getByText(/tetap bisa dipakai tanpa internet/)).toBeVisible();

    await fireEvent.press(screen.getByLabelText("Simpan PDF"));
    expect(props.onPdf).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByLabelText("Bagikan struk"));
    expect(props.onShare).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByLabelText("Coba lagi"));
    expect(props.onRetry).toHaveBeenCalledTimes(1);
  });

  it("never renders raw transport detail", async () => {
    await renderSheet({ message: "Printer tidak terhubung." });
    expect(screen.queryByText(/read failed/)).toBeNull();
    expect(screen.queryByText(/socket might closed/)).toBeNull();
  });
});
