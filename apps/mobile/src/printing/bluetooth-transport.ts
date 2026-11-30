import { requireOptionalNativeModule } from "expo";
import { PermissionsAndroid, Platform } from "react-native";

import { PrinterUnavailableError, type PrinterTransport } from "./sinks";
import type {
  BondedPrinter,
  EscposBluetoothNativeModule,
} from "../../modules/escpos-bluetooth";

/**
 * Generic ESC/POS over Bluetooth SPP (FR-040, DESIGN §7.6).
 *
 * Mainstream 58 mm and 80 mm receipt printers (Epson, Xprinter, Rongta, Zjiang,
 * Star, …) accept the same ESC/POS byte stream over the Bluetooth serial-port
 * profile. Pairing is left to Android Settings; this transport lists bonded
 * devices and writes the bytes `encodeEscPos` already produces. No vendor SDK
 * and no Epson ePOS terms are involved.
 *
 * The native module is loaded lazily so Jest and non-Android platforms can
 * still import the receipt screen. Every failure is surfaced as a Bahasa
 * `PrinterUnavailableError`; nothing is swallowed or retried silently.
 */

export type PrinterDevice = BondedPrinter;

/** Android CoD major class 6 = imaging. Printers report 0x06xx (RPP02N 0x0604). */
const BLUETOOTH_MAJOR_IMAGING = 0x06;

/**
 * A bonded device is offered as a print target only when its Class of Device
 * says imaging. A bonded fitness band reports wearable (0x07xx) and must never
 * be labelled `Cetak ke …` (H4).
 */
export function isPrinterClassDevice(device: PrinterDevice): boolean {
  const major = (device.deviceClass & 0x1f00) >> 8;
  return major === BLUETOOTH_MAJOR_IMAGING;
}

/** A bounded wait, so a dead socket never holds the receipt screen for 15 s. */
export const PRINT_TIMEOUT_MS = 10_000;

export interface EscposBluetoothBridge {
  isAvailable(): boolean;
  listBondedPrinters(): PrinterDevice[];
  print(address: string, bytes: number[]): Promise<void>;
  cancelPrint?(): void;
}

export interface BluetoothTransportDeps {
  platform: string;
  osVersion: number;
  loadModule(): EscposBluetoothBridge | null;
  requestConnectPermission(osVersion: number): Promise<boolean>;
  printTimeoutMs?: number;
}

function loadNativeModule(): EscposBluetoothBridge | null {
  // Optional lookup: null on web, Jest, and any build without the module.
  return requireOptionalNativeModule<EscposBluetoothNativeModule>("EscposBluetooth");
}

async function requestConnectPermission(osVersion: number): Promise<boolean> {
  if (Platform.OS !== "android") return false;
  // Android 11 and below grant BLUETOOTH at install time.
  if (osVersion < 31) return true;

  type AndroidPermission = Parameters<typeof PermissionsAndroid.check>[0];
  const permission = PermissionsAndroid.PERMISSIONS
    .BLUETOOTH_CONNECT as AndroidPermission | undefined;
  if (!permission) return true;

  if (await PermissionsAndroid.check(permission)) return true;
  const result = await PermissionsAndroid.request(permission, {
    title: "Izin Bluetooth",
    message:
      "Aplikasi memerlukan izin Bluetooth untuk mencetak struk ke printer.",
    buttonPositive: "Izinkan",
    buttonNegative: "Batal",
  });
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

export function defaultBluetoothDeps(): BluetoothTransportDeps {
  return {
    platform: Platform.OS,
    osVersion: Number(Platform.Version),
    loadModule: loadNativeModule,
    requestConnectPermission,
  };
}

export class BluetoothPrinterTransport implements PrinterTransport {
  private selected: PrinterDevice | null = null;

  constructor(private readonly deps: BluetoothTransportDeps = defaultBluetoothDeps()) {}

  private bridge(): EscposBluetoothBridge {
    const bridge = this.deps.loadModule();
    if (!bridge) {
      throw new PrinterUnavailableError(
        "Pencetakan langsung hanya tersedia di aplikasi Android.",
      );
    }
    return bridge;
  }

  async isAvailable(): Promise<boolean> {
    if (this.deps.platform !== "android") return false;
    try {
      return this.bridge().isAvailable();
    } catch {
      return false;
    }
  }

  async listPrinters(): Promise<PrinterDevice[]> {
    if (this.deps.platform !== "android") {
      throw new PrinterUnavailableError(
        "Pencetakan langsung hanya tersedia di aplikasi Android.",
      );
    }
    if (!(await this.deps.requestConnectPermission(this.deps.osVersion))) {
      throw new PrinterUnavailableError(
        "Izin Bluetooth ditolak. Izinkan akses Bluetooth untuk mencetak struk.",
      );
    }
    const bridge = this.bridge();
    if (!bridge.isAvailable()) {
      throw new PrinterUnavailableError(
        "Bluetooth mati. Nyalakan Bluetooth lalu coba lagi.",
      );
    }
    try {
      return bridge.listBondedPrinters().filter(isPrinterClassDevice);
    } catch {
      throw new PrinterUnavailableError("Daftar printer tidak dapat dibaca.");
    }
  }

  selectPrinter(device: PrinterDevice | null): void {
    this.selected = device;
  }

  selectedPrinter(): PrinterDevice | null {
    return this.selected;
  }

  async print(bytes: Uint8Array): Promise<void> {
    const selected = this.selected;
    if (!selected) {
      throw new PrinterUnavailableError("Pilih printer terlebih dahulu.");
    }
    const bridge = this.bridge();
    const timeoutMs = this.deps.printTimeoutMs ?? PRINT_TIMEOUT_MS;
    const { promise, resolve, reject } = Promise.withResolvers<void>();
    let settled = false;
    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      // Close the stalled SPP socket; the UI must not wait ~15 s.
      try {
        bridge.cancelPrint?.();
      } catch {
        // Best effort: the timeout still releases the screen.
      }
      reject(new PrinterUnavailableError());
    }, timeoutMs);

    try {
      bridge.print(selected.address, Array.from(bytes)).then(
        () => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          resolve();
        },
        (error: unknown) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          // Raw Java transport text (English, socket internals) never reaches
          // the cashier; the designed copy is the whole message.
          reject(
            error instanceof PrinterUnavailableError
              ? error
              : new PrinterUnavailableError(),
          );
        },
      );
    } catch {
      // A synchronous bridge throw must also release the timer and the screen.
      if (!settled) {
        settled = true;
        clearTimeout(timeout);
        reject(new PrinterUnavailableError());
      }
    }

    try {
      await promise;
    } catch (error) {
      throw error instanceof PrinterUnavailableError
        ? error
        : new PrinterUnavailableError();
    }
  }

  /** Best-effort cancellation of a pending write (H5 cancel path). */
  cancel(): void {
    try {
      this.deps.loadModule()?.cancelPrint?.();
    } catch {
      // The UI has already released; nothing else to report.
    }
  }
}
