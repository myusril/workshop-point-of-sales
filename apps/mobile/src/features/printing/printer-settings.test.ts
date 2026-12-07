import { parsePrinterSettings, PRINTER_KEY } from "@/features/printing/printer-settings";

describe("printer settings", () => {
  it("accepts a valid paired printer and width", () => {
    expect(
      parsePrinterSettings(
        JSON.stringify({ macAddress: "AA:BB:CC:DD:EE:FF", deviceName: "Printer", width: "80" }),
      ),
    ).toEqual({ macAddress: "AA:BB:CC:DD:EE:FF", deviceName: "Printer", width: "80" });
  });

  it("rejects corrupt data, bad MACs, and unknown widths", () => {
    expect(parsePrinterSettings(null)).toBeNull();
    expect(parsePrinterSettings("not-json")).toBeNull();
    expect(
      parsePrinterSettings(
        JSON.stringify({ macAddress: "aa:bb:cc:dd:ee:ff", deviceName: "P", width: "58" }),
      ),
    ).toBeNull();
    expect(
      parsePrinterSettings(
        JSON.stringify({ macAddress: "AA:BB:CC:DD:EE:FF", deviceName: "P", width: "42" }),
      ),
    ).toBeNull();
    expect(
      parsePrinterSettings(
        JSON.stringify({ macAddress: "AA:BB:CC:DD:EE:FF", deviceName: "", width: "58" }),
      ),
    ).toBeNull();
  });

  it("uses the frozen secure-storage key", () => {
    expect(PRINTER_KEY).toBe("workshop.printer.v1");
  });
});
