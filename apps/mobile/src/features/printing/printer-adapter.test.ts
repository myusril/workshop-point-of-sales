import { PermissionsAndroid, Platform } from "react-native";

jest.mock("expo-modules-core", () => ({
  requireNativeModule: jest.fn(),
}));

import { requireNativeModule } from "expo-modules-core";
import { createPrinterAdapter } from "@/features/printing/printer-adapter";

const mockedRequireNativeModule = jest.mocked(requireNativeModule);

type NativeMock = {
  listPairedDevices: jest.Mock;
  print: jest.Mock;
};

const native: NativeMock = {
  listPairedDevices: jest.fn(),
  print: jest.fn(),
};

function setPlatformVersion(version: number) {
  Object.defineProperty(Platform, "Version", { value: version, configurable: true });
}

function mockPermissions(result: "granted" | "denied") {
  jest
    .spyOn(PermissionsAndroid, "request")
    .mockResolvedValue(
      result === "granted" ? PermissionsAndroid.RESULTS.GRANTED : PermissionsAndroid.RESULTS.DENIED,
    );
  jest.spyOn(PermissionsAndroid, "check").mockResolvedValue(result === "granted");
}

describe("printer adapter", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setPlatformVersion(33);
    mockPermissions("granted");
    mockedRequireNativeModule.mockReturnValue(native as never);
  });

  it("requests CONNECT then SCAN on Android 12+ and lists paired devices", async () => {
    native.listPairedDevices.mockResolvedValue([
      { name: "Printer Kasir", address: "AA:BB:CC:DD:EE:FF" },
    ]);
    const adapter = createPrinterAdapter();

    await expect(adapter.listPaired()).resolves.toEqual([
      { deviceName: "Printer Kasir", macAddress: "AA:BB:CC:DD:EE:FF" },
    ]);

    expect(PermissionsAndroid.request).toHaveBeenNthCalledWith(
      1,
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
    );
    expect(PermissionsAndroid.request).toHaveBeenNthCalledWith(
      2,
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
    );
  });

  it("does not call the native module when permission is denied", async () => {
    mockPermissions("denied");
    const adapter = createPrinterAdapter();

    await expect(adapter.listPaired()).rejects.toMatchObject({
      name: "PrintError",
      kind: "PERMISSION_DENIED",
    });
    expect(native.listPairedDevices).not.toHaveBeenCalled();
  });

  it("uses the legacy BLUETOOTH check below Android 12", async () => {
    setPlatformVersion(30);
    native.listPairedDevices.mockResolvedValue([]);
    const adapter = createPrinterAdapter();

    await expect(adapter.listPaired()).resolves.toEqual([]);
    expect(PermissionsAndroid.check).toHaveBeenCalledWith("android.permission.BLUETOOTH");
  });

  it("prints through the native module and maps native error codes", async () => {
    native.print.mockResolvedValueOnce(true);
    const adapter = createPrinterAdapter();
    await expect(
      adapter.print({
        macAddress: "AA:BB:CC:DD:EE:FF",
        payload: "G0AAQ==",
        width: "58",
      }),
    ).resolves.toBeUndefined();
    expect(native.print).toHaveBeenCalledWith("AA:BB:CC:DD:EE:FF", "G0AAQ==");

    native.print.mockRejectedValueOnce({ code: "CONNECT_FAILED" });
    await expect(
      adapter.print({ macAddress: "AA:BB:CC:DD:EE:FF", payload: "x", width: "58" }),
    ).rejects.toMatchObject({ kind: "CONNECT_FAILED" });
  });

  it("maps a native list rejection instead of leaving the caller hanging", async () => {
    native.listPairedDevices.mockRejectedValueOnce({ code: "PERMISSION_DENIED" });
    const adapter = createPrinterAdapter();

    await expect(adapter.listPaired()).rejects.toMatchObject({
      name: "PrintError",
      kind: "PERMISSION_DENIED",
    });
  });

  it("times out listPaired instead of leaving the spinner running", async () => {
    native.listPairedDevices.mockReturnValue(new Promise(() => undefined));
    const adapter = createPrinterAdapter(10);

    await expect(adapter.listPaired()).rejects.toMatchObject({
      name: "PrintError",
      kind: "TIMEOUT",
    });
  });

  it("times out instead of hanging the UI", async () => {
    native.print.mockReturnValue(new Promise(() => undefined));
    const adapter = createPrinterAdapter(10);

    await expect(
      adapter.print({ macAddress: "AA:BB:CC:DD:EE:FF", payload: "x", width: "58" }),
    ).rejects.toMatchObject({ kind: "TIMEOUT" });
  });

  it("reports an unavailable module instead of crashing", async () => {
    mockedRequireNativeModule.mockImplementation(() => {
      throw new Error("missing native module");
    });
    const adapter = createPrinterAdapter();

    await expect(adapter.listPaired()).rejects.toMatchObject({
      kind: "BLUETOOTH_UNAVAILABLE",
    });
  });
});
