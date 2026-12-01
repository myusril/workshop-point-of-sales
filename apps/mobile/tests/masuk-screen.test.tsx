import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import MasukScreen from "@/app/masuk";
import { ApiError, NetworkError } from "@/src/api/client";
import { ThemeProvider } from "@/src/theme/ThemeProvider";

const mockReplace = jest.fn();
const mockSignIn = jest.fn();
const mockClearMessage = jest.fn();
const mockAuth = { signIn: mockSignIn, message: null as string | null, clearMessage: mockClearMessage };

jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace, back: jest.fn(), push: jest.fn() }),
}));

jest.mock("@/src/providers/AuthProvider", () => ({
  useAuth: () => mockAuth,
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

async function fillCredentials(identifier = "dewi", password = "rahasia") {
  await fireEvent.changeText(
    screen.getByLabelText("Email, nama pengguna, atau nomor HP"),
    identifier,
  );
  await fireEvent.changeText(screen.getByLabelText("Kata sandi"), password);
}

describe("masuk (Meja v6)", () => {
  beforeEach(() => {
    mockReplace.mockClear();
    mockSignIn.mockReset();
    mockClearMessage.mockClear();
    mockAuth.message = null;
  });

  it("shows the offline-first explanation and blocks an empty submit", async () => {
    await render(wrap(<MasukScreen />));
    expect(screen.getByText("Workshop POS")).toBeOnTheScreen();
    expect(screen.getByText(/penjualan tetap bisa dilakukan saat offline/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Masuk" }));
    expect(screen.getByText("Isi email/nama pengguna dan kata sandi.")).toBeOnTheScreen();
    expect(mockSignIn).not.toHaveBeenCalled();
    expect(mockClearMessage).toHaveBeenCalled();
  });

  it("trims the identifier, signs in, and routes to the role home", async () => {
    mockSignIn.mockResolvedValue(undefined);
    await render(wrap(<MasukScreen />));
    await fillCredentials("  dewi  ", "rahasia");
    await fireEvent.press(screen.getByRole("button", { name: "Masuk" }));

    await waitFor(() => expect(mockSignIn).toHaveBeenCalledWith("dewi", "rahasia"));
    expect(mockReplace).toHaveBeenCalledWith("/");
  });

  it("states a network failure in plain Bahasa instead of a generic error", async () => {
    mockSignIn.mockRejectedValue(new NetworkError());
    await render(wrap(<MasukScreen />));
    await fillCredentials();
    await fireEvent.press(screen.getByRole("button", { name: "Masuk" }));

    expect(
      await screen.findByText("Tidak dapat terhubung ke server. Periksa jaringan lalu coba lagi."),
    ).toBeOnTheScreen();
  });

  it("shows server field errors next to the field and keeps the identifier", async () => {
    mockSignIn.mockRejectedValue(
      new ApiError({
        status: 422,
        code: "INVALID_CREDENTIALS",
        message: "Periksa data masuk.",
        fieldErrors: { identifier: ["Akun tidak dikenal."] },
      }),
    );
    await render(wrap(<MasukScreen />));
    await fillCredentials("dewi", "salah");
    await fireEvent.press(screen.getByRole("button", { name: "Masuk" }));

    expect(await screen.findByText("Periksa data masuk.")).toBeOnTheScreen();
    expect(screen.getByText("Akun tidak dikenal.")).toBeOnTheScreen();
    expect(screen.getByLabelText("Email, nama pengguna, atau nomor HP")).toHaveDisplayValue("dewi");
  });

  it("shows a session notice before the user submits again", async () => {
    mockAuth.message = "Sesi berakhir. Masuk lagi.";
    await render(wrap(<MasukScreen />));
    expect(screen.getByText("Sesi berakhir. Masuk lagi.")).toBeOnTheScreen();
  });
});
