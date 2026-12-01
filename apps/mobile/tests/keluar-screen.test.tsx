import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import KeluarScreen from "@/app/keluar";
import { ThemeProvider } from "@/src/theme/ThemeProvider";

const mockBack = jest.fn();
const mockReplace = jest.fn();
const mockSignOut = jest.fn();

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ pending: "2" }),
  useRouter: () => ({ back: mockBack, replace: mockReplace, push: jest.fn() }),
}));

jest.mock("@/src/providers/AuthProvider", () => ({
  useAuth: () => ({ signOut: mockSignOut }),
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

describe("keluar dan hapus data lokal (Meja v6)", () => {
  beforeEach(() => {
    mockBack.mockClear();
    mockReplace.mockClear();
    mockSignOut.mockReset();
  });

  it("states the queue that will be destroyed and keeps the action disabled until a reason exists", async () => {
    await render(wrap(<KeluarScreen />));
    expect(screen.getByText("2 transaksi belum tersinkron")).toBeOnTheScreen();
    expect(screen.getByText(/menghapus antrean, struk lokal, data pelanggan, dan kendaraan/)).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Keluar dan hapus data lokal" })).toBeDisabled();
    expect(
      screen.getByText("Isi alasan minimal 10 karakter untuk mengaktifkan tombol keluar."),
    ).toBeOnTheScreen();
  });

  it("keeps the action disabled and explains the reason gate for a short reason", async () => {
    await render(wrap(<KeluarScreen />));
    await fireEvent.changeText(screen.getByLabelText("Alasan (wajib)"), "pendek");
    expect(
      screen.getByText("Isi alasan minimal 10 karakter untuk mengaktifkan tombol keluar."),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Keluar dan hapus data lokal" })).toBeDisabled();
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it("signs out with the explicit discard flag once the reason is valid", async () => {
    mockSignOut.mockResolvedValue(undefined);
    await render(wrap(<KeluarScreen />));
    await fireEvent.changeText(
      screen.getByLabelText("Alasan (wajib)"),
      "perangkat dikembalikan ke pemilik",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Keluar dan hapus data lokal" }));

    await waitFor(() =>
      expect(mockSignOut).toHaveBeenCalledWith({ discardUnsynced: true }),
    );
    expect(mockReplace).toHaveBeenCalledWith("/masuk");
  });

  it("keeps the user on the screen when the sign-out fails", async () => {
    mockSignOut.mockRejectedValue(new Error("network"));
    await render(wrap(<KeluarScreen />));
    await fireEvent.changeText(
      screen.getByLabelText("Alasan (wajib)"),
      "perangkat dikembalikan ke pemilik",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Keluar dan hapus data lokal" }));

    expect(await screen.findByText("Keluar gagal. Coba lagi.")).toBeOnTheScreen();
    expect(mockReplace).not.toHaveBeenCalledWith("/masuk");
  });

  it("offers the sync-first path and a safe stay action", async () => {
    await render(wrap(<KeluarScreen />));
    await fireEvent.press(screen.getByRole("button", { name: "Sinkronkan dulu" }));
    expect(mockReplace).toHaveBeenCalledWith("/sinkron");

    await fireEvent.press(screen.getByRole("button", { name: "Tetap di sini" }));
    expect(mockBack).toHaveBeenCalledTimes(1);
  });
});
