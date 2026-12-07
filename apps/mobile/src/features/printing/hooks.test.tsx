const mockAuth = {
  client: {
    receiptPdfUrl: jest.fn(
      () => "https://pos.example.com/api/v1/outlets/o/transactions/t/receipt.pdf",
    ),
  },
  token: "session-token" as string | null,
};

jest.mock("@/features/auth/session", () => ({
  useAuth: () => mockAuth,
}));

jest.mock("@/features/printing/printer-adapter", () => {
  class MockPrintError extends Error {
    kind: string;

    constructor(kind: string) {
      super(kind);
      this.kind = kind;
    }
  }
  return {
    printerAdapter: {
      ensurePermissions: jest.fn(),
      listPaired: jest.fn(),
      print: jest.fn(),
    },
    PrintError: MockPrintError,
    PRINT_ERROR_MESSAGES: {
      PERMISSION_DENIED: "Izin Bluetooth ditolak.",
      BLUETOOTH_UNAVAILABLE: "Bluetooth tidak aktif.",
      NO_PAIRED_PRINTER: "Belum ada printer terpasang.",
      PRINTER_NOT_FOUND: "Printer tidak ditemukan.",
      CONNECT_FAILED: "Tidak dapat terhubung ke printer.",
      PRINT_FAILED: "Cetak gagal.",
      TIMEOUT: "Printer tidak merespons.",
    },
  };
});

jest.mock("@/features/printing/pdf-adapter", () => {
  class MockReceiptPdfError extends Error {
    kind: string;

    constructor(kind: string) {
      super(kind);
      this.kind = kind;
    }
  }
  return {
    receiptPdfAdapter: {
      download: jest.fn(),
      share: jest.fn(),
      clearCache: jest.fn(),
    },
    ReceiptPdfError: MockReceiptPdfError,
  };
});

import { act, renderHook } from "@testing-library/react-native";
import { printerAdapter, PrintError } from "@/features/printing/printer-adapter";
import { receiptPdfAdapter, ReceiptPdfError } from "@/features/printing/pdf-adapter";
import { usePrintReceipt, useReceiptPdf } from "@/features/printing/hooks";
import { buildTestReceiptTransaction } from "@/features/printing/test-receipt";

const transaction = buildTestReceiptTransaction({
  id: "22222222-2222-4222-8222-222222222222",
  taxRate: "11.00",
  taxInclusive: false,
});
const outlet = { name: "Bengkel Jaya", receiptHeader: null, receiptFooter: null };
const settings = {
  macAddress: "AA:BB:CC:DD:EE:FF",
  deviceName: "Printer Kasir",
  width: "58" as const,
};

const ensurePermissions = jest.mocked(printerAdapter.ensurePermissions);
const listPaired = jest.mocked(printerAdapter.listPaired);
const nativePrint = jest.mocked(printerAdapter.print);
const download = jest.mocked(receiptPdfAdapter.download);
const share = jest.mocked(receiptPdfAdapter.share);

describe("print state machine", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    ensurePermissions.mockResolvedValue("granted");
    listPaired.mockResolvedValue([
      { deviceName: "Printer Kasir", macAddress: "AA:BB:CC:DD:EE:FF" },
    ]);
    nativePrint.mockResolvedValue();
  });

  it("walks permission → discovery → printing → success", async () => {
    const { result } = await renderHook(() => usePrintReceipt());

    await act(async () => {
      await result.current.print(transaction, outlet, settings);
    });

    expect(ensurePermissions).toHaveBeenCalledTimes(1);
    expect(listPaired).toHaveBeenCalledTimes(1);
    expect(nativePrint).toHaveBeenCalledWith(
      expect.objectContaining({
        macAddress: "AA:BB:CC:DD:EE:FF",
        width: "58",
        payload: expect.any(String),
      }),
    );
    expect(result.current.status).toEqual({ state: "success" });
  });

  it("fails without a selected printer", async () => {
    const { result } = await renderHook(() => usePrintReceipt());
    await act(async () => {
      await result.current.print(transaction, outlet, null);
    });
    expect(result.current.status).toMatchObject({
      state: "failed",
      kind: "PRINTER_NOT_FOUND",
    });
    expect(ensurePermissions).not.toHaveBeenCalled();
  });

  it("handles permission denial before any native call", async () => {
    ensurePermissions.mockResolvedValue("denied");
    const { result } = await renderHook(() => usePrintReceipt());

    await act(async () => {
      await result.current.print(transaction, outlet, settings);
    });

    expect(result.current.status).toMatchObject({
      state: "failed",
      kind: "PERMISSION_DENIED",
    });
    expect(nativePrint).not.toHaveBeenCalled();
  });

  it("handles no paired printer and a missing selected printer", async () => {
    listPaired.mockResolvedValueOnce([]);
    const first = await renderHook(() => usePrintReceipt());
    await act(async () => {
      await first.result.current.print(transaction, outlet, settings);
    });
    expect(first.result.current.status).toMatchObject({
      state: "failed",
      kind: "NO_PAIRED_PRINTER",
    });

    listPaired.mockResolvedValueOnce([{ deviceName: "Lain", macAddress: "11:22:33:44:55:66" }]);
    const second = await renderHook(() => usePrintReceipt());
    await act(async () => {
      await second.result.current.print(transaction, outlet, settings);
    });
    expect(second.result.current.status).toMatchObject({
      state: "failed",
      kind: "PRINTER_NOT_FOUND",
    });
  });

  it("maps native failures and offers the retry state", async () => {
    nativePrint.mockRejectedValue(new PrintError("PRINT_FAILED"));
    const { result } = await renderHook(() => usePrintReceipt());

    await act(async () => {
      await result.current.print(transaction, outlet, settings);
    });

    expect(result.current.status).toMatchObject({
      state: "failed",
      kind: "PRINT_FAILED",
    });

    nativePrint.mockResolvedValueOnce();
    await act(async () => {
      await result.current.print(transaction, outlet, settings);
    });
    expect(result.current.status).toEqual({ state: "success" });
  });
});

describe("PDF state machine", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.token = "session-token";
    download.mockResolvedValue({ uri: "file:///cache/INV.pdf", filename: "INV.pdf" });
    share.mockResolvedValue();
  });

  it("downloads then shares with the bearer session", async () => {
    const { result } = await renderHook(() => useReceiptPdf());

    await act(async () => {
      await result.current.sharePdf("outlet-id", transaction);
    });

    expect(download).toHaveBeenCalledWith(
      expect.objectContaining({
        url: expect.stringContaining("/receipt.pdf"),
        token: "session-token",
        invoiceNumber: transaction.invoiceNumber,
      }),
    );
    expect(share).toHaveBeenCalled();
    expect(result.current.status).toEqual({ state: "success" });
  });

  it("maps receipt failures and session loss", async () => {
    download.mockRejectedValueOnce(new ReceiptPdfError("not-found"));
    const hook = await renderHook(() => useReceiptPdf());
    await act(async () => {
      await hook.result.current.sharePdf("outlet-id", transaction);
    });
    expect(hook.result.current.status).toMatchObject({ state: "failed", kind: "not-found" });

    mockAuth.token = null;
    await act(async () => {
      hook.rerender(undefined);
    });
    await act(async () => {
      await hook.result.current.sharePdf("outlet-id", transaction);
    });
    expect(hook.result.current.status).toMatchObject({ state: "failed", kind: "unauthorized" });
  });
});
