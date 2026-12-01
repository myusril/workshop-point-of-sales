import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import KunciScreen from "@/app/kunci";
import PinBaruScreen from "@/app/pin-baru";
import { ThemeProvider } from "@/src/theme/ThemeProvider";

const mockReplace = jest.fn();
const mockBack = jest.fn();
const mockSetPin = jest.fn();
const mockUnlock = jest.fn();
const mockForgetDevice = jest.fn();

const mockAuth = {
  session: {
    user: { id: "u1", name: "Dewi", email: "dewi@example.com", username: "dewi", phone: "", role: "CASHIER" },
    activeOutletId: "11111111-1111-4111-8111-111111111111",
    outlets: [],
    allowedActions: ["create_sale"],
    idleTimeoutMinutes: 2,
    sessionExpiresAt: "2026-11-27T10:00:00.000Z",
    signedInAt: "2026-11-27T01:00:00.000Z",
    tokenExpiresAt: null,
  },
  setPin: mockSetPin,
  unlock: mockUnlock,
  forgetDevice: mockForgetDevice,
  hasPin: true,
};

let mockSyncState = { pendingTotal: 0, lastError: null as string | null };

jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace, back: mockBack, push: jest.fn() }),
}));

jest.mock("@/src/providers/AuthProvider", () => ({
  useAuth: () => mockAuth,
}));

jest.mock("@/src/providers/SyncProvider", () => ({
  useSync: () => mockSyncState,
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

async function typePin(pin: string) {
  for (const digit of pin) {
    await fireEvent.press(screen.getByLabelText(digit));
  }
}

describe("PIN enrollment (Meja v6)", () => {
  beforeEach(() => {
    mockReplace.mockClear();
    mockSetPin.mockReset();
    mockUnlock.mockReset();
    mockForgetDevice.mockReset();
    mockSyncState = { pendingTotal: 0, lastError: null };
  });

  it("keeps the primary action disabled until six digits are entered and says why", async () => {
    await render(wrap(<PinBaruScreen />));
    expect(screen.getByRole("button", { name: "Lanjut" })).toBeDisabled();
    expect(screen.getByText("PIN 6 angka diperlukan.")).toBeOnTheScreen();
    expect(screen.getByText(/tidak menggantikan kata sandi akun/)).toBeOnTheScreen();
  });

  it("moves to confirmation, explains a mismatch, and resets to the first step", async () => {
    await render(wrap(<PinBaruScreen />));
    await typePin("123456");
    await fireEvent.press(screen.getByRole("button", { name: "Lanjut" }));
    expect(screen.getByText(/Ulangi PIN yang sama/)).toBeOnTheScreen();

    await typePin("123455");
    await fireEvent.press(screen.getByRole("button", { name: "Simpan PIN" }));
    expect(screen.getByText("PIN tidak sama. Ulangi dari awal.")).toBeOnTheScreen();
    expect(screen.getByText(/Masukkan 6 angka/)).toBeOnTheScreen();
    expect(mockSetPin).not.toHaveBeenCalled();
  });

  it("stores the confirmed PIN and opens the role home", async () => {
    mockSetPin.mockResolvedValue(undefined);
    await render(wrap(<PinBaruScreen />));
    await typePin("123456");
    await fireEvent.press(screen.getByRole("button", { name: "Lanjut" }));
    await typePin("123456");
    await fireEvent.press(screen.getByRole("button", { name: "Simpan PIN" }));

    await waitFor(() => expect(mockSetPin).toHaveBeenCalledWith("123456"));
    expect(mockReplace).toHaveBeenCalledWith("/");
  });

  it("reports a storage failure without leaving the screen", async () => {
    mockSetPin.mockRejectedValue(new Error("secure store unavailable"));
    await render(wrap(<PinBaruScreen />));
    await typePin("123456");
    await fireEvent.press(screen.getByRole("button", { name: "Lanjut" }));
    await typePin("123456");
    await fireEvent.press(screen.getByRole("button", { name: "Simpan PIN" }));

    expect(await screen.findByText("PIN tidak dapat disimpan. Coba lagi.")).toBeOnTheScreen();
    expect(mockReplace).not.toHaveBeenCalled();
  });
});

describe("device lock (Meja v6)", () => {
  beforeEach(() => {
    mockReplace.mockClear();
    mockBack.mockClear();
    mockSetPin.mockReset();
    mockUnlock.mockReset();
    mockForgetDevice.mockReset();
    mockSyncState = { pendingTotal: 0, lastError: null };
  });

  it("shows the identity, role, pending queue, and fills one dot per digit", async () => {
    mockSyncState = { pendingTotal: 2, lastError: null };
    await render(wrap(<KunciScreen />));
    expect(screen.getByText("Dewi · Kasir")).toBeOnTheScreen();
    expect(
      screen.getByText("2 transaksi menunggu sinkron di perangkat ini."),
    ).toBeOnTheScreen();

    await typePin("12");
    expect(screen.getByLabelText("2 dari 6 angka terisi")).toBeOnTheScreen();
  });

  it("submits automatically at six digits and shows the wrong-PIN message", async () => {
    mockUnlock.mockResolvedValue({ ok: false, message: "PIN salah. Sisa 2 percobaan." });
    await render(wrap(<KunciScreen />));
    await typePin("123456");

    await waitFor(() => expect(mockUnlock).toHaveBeenCalledWith("123456"));
    expect(await screen.findByText("PIN salah. Sisa 2 percobaan.")).toBeOnTheScreen();
    expect(screen.getByLabelText("0 dari 6 angka terisi")).toBeOnTheScreen();
  });

  it("unlocks into the app when the PIN is accepted", async () => {
    mockUnlock.mockResolvedValue({ ok: true });
    await render(wrap(<KunciScreen />));
    await typePin("123456");

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/"));
    expect(mockForgetDevice).not.toHaveBeenCalled();
  });

  it("forgets the device and falls back to the password screen when the PIN is locked out", async () => {
    mockUnlock.mockResolvedValue({
      ok: false,
      message: "PIN terkunci. Masuk dengan kata sandi.",
      requiresFullLogin: true,
    });
    mockForgetDevice.mockResolvedValue(undefined);
    await render(wrap(<KunciScreen />));
    await typePin("123456");

    await waitFor(() => expect(mockForgetDevice).toHaveBeenCalledTimes(1));
    expect(mockReplace).toHaveBeenCalledWith("/masuk");
  });

  it("offers the password route through an explicit action", async () => {
    mockForgetDevice.mockResolvedValue(undefined);
    await render(wrap(<KunciScreen />));
    await fireEvent.press(screen.getByLabelText("Lupa PIN? Masuk dengan kata sandi"));

    await waitFor(() => expect(mockForgetDevice).toHaveBeenCalledTimes(1));
    expect(mockReplace).toHaveBeenCalledWith("/masuk");
  });

  it("keeps a sync warning visible under the keypad", async () => {
    mockSyncState = { pendingTotal: 0, lastError: "Sinkron gagal. Akan dicoba lagi otomatis." };
    await render(wrap(<KunciScreen />));
    expect(screen.getByText("Sinkron gagal. Akan dicoba lagi otomatis.")).toBeOnTheScreen();
  });
});
