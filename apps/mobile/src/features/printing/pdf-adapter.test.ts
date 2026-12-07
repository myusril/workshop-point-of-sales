const mockExisting = new Set<string>();

jest.mock("expo-file-system", () => {
  class MockFile {
    static downloadFileAsync = jest.fn(async (_url: string, destination: { uri: string }) => {
      mockExisting.add(destination.uri);
      return { uri: destination.uri };
    });

    static reset() {
      mockExisting.clear();
      MockFile.downloadFileAsync.mockClear();
    }

    uri: string;

    constructor(...parts: unknown[]) {
      const last = parts[parts.length - 1];
      this.uri =
        typeof last === "string" && last.startsWith("file:")
          ? last
          : `file:///cache/${String(last)}`;
    }

    get exists() {
      return mockExisting.has(this.uri);
    }

    delete() {
      mockExisting.delete(this.uri);
    }
  }

  return { File: MockFile, Paths: { cache: { uri: "file:///cache" } } };
});

jest.mock("expo-sharing", () => ({
  isAvailableAsync: jest.fn(),
  shareAsync: jest.fn(),
}));

import { File } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { createReceiptPdfAdapter, ReceiptPdfError } from "@/features/printing/pdf-adapter";

const download = jest.mocked(File.downloadFileAsync);
const isAvailable = jest.mocked(Sharing.isAvailableAsync);
const share = jest.mocked(Sharing.shareAsync);

describe("receipt PDF adapter", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    download.mockImplementation(async (_url, destination) => {
      mockExisting.add(destination.uri);
      return { uri: destination.uri } as never;
    });
    isAvailable.mockResolvedValue(true);
    share.mockResolvedValue();
  });

  it("downloads with the bearer header, never a token in the URL", async () => {
    const adapter = createReceiptPdfAdapter();
    const result = await adapter.download({
      url: "https://pos.example.com/receipt.pdf",
      token: "secret-token",
      invoiceNumber: "INV/2026 001",
    });

    expect(result.filename).toBe("INV_2026_001.pdf");
    expect(download).toHaveBeenCalledWith(
      "https://pos.example.com/receipt.pdf",
      expect.objectContaining({ uri: "file:///cache/INV_2026_001.pdf" }),
      expect.objectContaining({
        headers: { authorization: "Bearer secret-token" },
        idempotent: true,
      }),
    );
  });

  it("shares the downloaded file as application/pdf", async () => {
    const adapter = createReceiptPdfAdapter();
    await adapter.share({ uri: "file:///cache/INV.pdf", filename: "INV.pdf" });

    expect(share).toHaveBeenCalledWith("file:///cache/INV.pdf", {
      mimeType: "application/pdf",
      dialogTitle: "Bagikan struk",
    });
  });

  it("reports an unavailable share sheet", async () => {
    isAvailable.mockResolvedValue(false);
    const adapter = createReceiptPdfAdapter();

    await expect(
      adapter.share({ uri: "file:///cache/INV.pdf", filename: "INV.pdf" }),
    ).rejects.toMatchObject({ kind: "sharing-unavailable" });
  });

  it("maps HTTP status failures from the download", async () => {
    download.mockRejectedValueOnce(new Error("UnableToDownload: status code 404"));
    const adapter = createReceiptPdfAdapter();

    await expect(
      adapter.download({
        url: "https://pos.example.com/receipt.pdf",
        token: "t",
        invoiceNumber: "INV-1",
      }),
    ).rejects.toMatchObject({ kind: "not-found" });
  });

  it("deletes a stale cached file before downloading", async () => {
    mockExisting.add("file:///cache/INV-1.pdf");
    const adapter = createReceiptPdfAdapter();
    await adapter.download({
      url: "https://pos.example.com/receipt.pdf",
      token: "t",
      invoiceNumber: "INV-1",
    });

    expect(download).toHaveBeenCalledTimes(1);
  });

  it("clears cached PDFs without throwing", async () => {
    const adapter = createReceiptPdfAdapter();
    const downloaded = await adapter.download({
      url: "https://pos.example.com/receipt.pdf",
      token: "t",
      invoiceNumber: "INV-2",
    });
    expect(mockExisting.has(downloaded.uri)).toBe(true);

    await adapter.clearCache();
    expect(mockExisting.has(downloaded.uri)).toBe(false);
  });

  it("keeps the error type for consumers", () => {
    expect(new ReceiptPdfError("forbidden")).toBeInstanceOf(Error);
  });
});
