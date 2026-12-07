import * as SecureStore from "expo-secure-store";
import type { PrinterWidth } from "@/features/printing/receipt-builder";

export const PRINTER_KEY = ["workshop", "printer", "v1"].join(".");
const MAC_PATTERN = /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/;

export type PrinterSettings = {
  macAddress: string;
  deviceName: string;
  width: PrinterWidth;
};

export function parsePrinterSettings(raw: string | null): PrinterSettings | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<PrinterSettings> | null;
    if (!parsed || typeof parsed !== "object") return null;
    if (typeof parsed.macAddress !== "string" || !MAC_PATTERN.test(parsed.macAddress)) return null;
    if (parsed.width !== "58" && parsed.width !== "80") return null;
    if (typeof parsed.deviceName !== "string" || parsed.deviceName.length === 0) return null;
    return {
      macAddress: parsed.macAddress,
      deviceName: parsed.deviceName,
      width: parsed.width,
    };
  } catch {
    return null;
  }
}

export async function readPrinterSettings(): Promise<PrinterSettings | null> {
  const raw = await SecureStore.getItemAsync(PRINTER_KEY);
  const settings = parsePrinterSettings(raw);
  if (!settings && raw) await SecureStore.deleteItemAsync(PRINTER_KEY);
  return settings;
}

export async function savePrinterSettings(settings: PrinterSettings): Promise<void> {
  await SecureStore.setItemAsync(PRINTER_KEY, JSON.stringify(settings));
}

export async function clearPrinterSettings(): Promise<void> {
  await SecureStore.deleteItemAsync(PRINTER_KEY);
}
