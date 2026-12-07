import { PermissionsAndroid, Platform } from "react-native";
import { requireNativeModule } from "expo-modules-core";
import type { PrinterWidth } from "@/features/printing/receipt-builder";

export type PrinterDevice = { deviceName: string; macAddress: string };

export type PrintErrorKind =
  | "PERMISSION_DENIED"
  | "BLUETOOTH_UNAVAILABLE"
  | "NO_PAIRED_PRINTER"
  | "PRINTER_NOT_FOUND"
  | "CONNECT_FAILED"
  | "PRINT_FAILED"
  | "TIMEOUT";

export class PrintError extends Error {
  readonly kind: PrintErrorKind;

  constructor(kind: PrintErrorKind, message?: string) {
    super(message ?? kind);
    this.name = "PrintError";
    this.kind = kind;
  }
}

type NativeBluetoothEscpos = {
  listPairedDevices(): Promise<{ name: string; address: string }[]>;
  print(macAddress: string, payloadBase64: string): Promise<boolean>;
};

export type PrinterAdapter = {
  ensurePermissions(): Promise<"granted" | "denied">;
  listPaired(): Promise<PrinterDevice[]>;
  print(input: { macAddress: string; payload: string; width: PrinterWidth }): Promise<void>;
};

export const PRINT_TIMEOUT_MS = 20_000;

function nativeModule(): NativeBluetoothEscpos {
  try {
    return requireNativeModule<NativeBluetoothEscpos>("BluetoothEscpos");
  } catch {
    throw new PrintError("BLUETOOTH_UNAVAILABLE", "Modul Bluetooth tidak tersedia");
  }
}

function nativeKind(error: unknown, fallback: PrintErrorKind): PrintErrorKind {
  const code = (error as { code?: unknown } | null)?.code;
  switch (code) {
    case "PERMISSION_DENIED":
    case "BLUETOOTH_UNAVAILABLE":
    case "PRINTER_NOT_FOUND":
    case "CONNECT_FAILED":
    case "PRINT_FAILED":
    case "TIMEOUT":
      return code;
    default:
      return fallback;
  }
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  const { promise: wrapped, resolve, reject } = Promise.withResolvers<T>();
  const timer = setTimeout(() => {
    reject(new PrintError("TIMEOUT", "Printer tidak merespons"));
  }, timeoutMs);
  promise.then(
    (value) => {
      clearTimeout(timer);
      resolve(value);
    },
    (error: unknown) => {
      clearTimeout(timer);
      reject(error);
    },
  );
  return wrapped;
}

export function createPrinterAdapter(timeoutMs = PRINT_TIMEOUT_MS): PrinterAdapter {
  return {
    async ensurePermissions() {
      const apiLevel = typeof Platform.Version === "number" ? Platform.Version : 0;
      if (apiLevel >= 31) {
        const connect = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
        );
        if (connect !== PermissionsAndroid.RESULTS.GRANTED) return "denied";
        const scan = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
        );
        if (scan !== PermissionsAndroid.RESULTS.GRANTED) return "denied";
        return "granted";
      }
      const legacy = "android.permission.BLUETOOTH" as Parameters<
        typeof PermissionsAndroid.check
      >[0];
      return (await PermissionsAndroid.check(legacy)) ? "granted" : "denied";
    },

    async listPaired() {
      const permission = await this.ensurePermissions();
      if (permission !== "granted") {
        throw new PrintError("PERMISSION_DENIED", "Izin Bluetooth ditolak");
      }
      try {
        const devices = await withTimeout(nativeModule().listPairedDevices(), timeoutMs);
        return devices.map((device) => ({
          deviceName: device.name || device.address,
          macAddress: device.address,
        }));
      } catch (error) {
        if (error instanceof PrintError) throw error;
        throw new PrintError(
          nativeKind(error, "BLUETOOTH_UNAVAILABLE"),
          "Gagal membaca printer terpasang",
        );
      }
    },

    async print({ macAddress, payload }) {
      const permission = await this.ensurePermissions();
      if (permission !== "granted") {
        throw new PrintError("PERMISSION_DENIED", "Izin Bluetooth ditolak");
      }
      try {
        await withTimeout(nativeModule().print(macAddress, payload), timeoutMs);
      } catch (error) {
        if (error instanceof PrintError) throw error;
        throw new PrintError(nativeKind(error, "PRINT_FAILED"), "Cetak gagal");
      }
    },
  };
}

export const printerAdapter = createPrinterAdapter();

export const PRINT_ERROR_MESSAGES: Record<PrintErrorKind, string> = {
  PERMISSION_DENIED: "Izin Bluetooth ditolak. Aktifkan di Pengaturan Android atau gunakan PDF.",
  BLUETOOTH_UNAVAILABLE: "Bluetooth tidak aktif.",
  NO_PAIRED_PRINTER: "Belum ada printer terpasang. Pasangkan lewat Pengaturan Android.",
  PRINTER_NOT_FOUND: "Printer tidak ditemukan. Pilih ulang.",
  CONNECT_FAILED: "Tidak dapat terhubung ke printer.",
  PRINT_FAILED: "Cetak gagal. Periksa kertas/printer.",
  TIMEOUT: "Printer tidak merespons.",
};
