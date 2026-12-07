import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

export type PdfErrorKind =
  | "unauthorized"
  | "forbidden"
  | "not-found"
  | "download-failed"
  | "sharing-unavailable"
  | "share-failed";

export class ReceiptPdfError extends Error {
  readonly kind: PdfErrorKind;

  constructor(kind: PdfErrorKind, message?: string) {
    super(message ?? kind);
    this.name = "ReceiptPdfError";
    this.kind = kind;
  }
}

const cachedFiles = new Set<string>();

function safeFilename(invoiceNumber: string): string {
  const base = invoiceNumber.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 80) || "receipt";
  return base.endsWith(".pdf") ? base : `${base}.pdf`;
}

function pdfKindFromError(error: unknown): PdfErrorKind {
  const message = error instanceof Error ? error.message : String(error);
  if (/\b401\b/.test(message)) return "unauthorized";
  if (/\b403\b/.test(message)) return "forbidden";
  if (/\b404\b/.test(message)) return "not-found";
  return "download-failed";
}

export type ReceiptPdfAdapter = {
  download(input: {
    url: string;
    token: string;
    invoiceNumber: string;
  }): Promise<{ uri: string; filename: string }>;
  share(input: { uri: string; filename: string }): Promise<void>;
  clearCache(): Promise<void>;
};

export function createReceiptPdfAdapter(): ReceiptPdfAdapter {
  return {
    async download({ url, token, invoiceNumber }) {
      const filename = safeFilename(invoiceNumber);
      const target = new File(Paths.cache, filename);
      try {
        if (target.exists) target.delete();
        const file = await File.downloadFileAsync(url, target, {
          headers: { authorization: `Bearer ${token}` },
          idempotent: true,
        });
        cachedFiles.add(file.uri);
        return { uri: file.uri, filename };
      } catch (error) {
        throw new ReceiptPdfError(pdfKindFromError(error), "Gagal mengunduh struk.");
      }
    },

    async share({ uri }) {
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        throw new ReceiptPdfError(
          "sharing-unavailable",
          "Berbagi tidak tersedia di perangkat ini.",
        );
      }
      try {
        await Sharing.shareAsync(uri, {
          mimeType: "application/pdf",
          dialogTitle: "Bagikan struk",
        });
      } catch (error) {
        throw new ReceiptPdfError(
          "share-failed",
          error instanceof Error ? error.message : "Gagal membagikan struk.",
        );
      }
    },

    async clearCache() {
      for (const uri of cachedFiles) {
        try {
          const file = new File(uri);
          if (file.exists) file.delete();
        } catch {
          // Cache cleanup must never block sign-out.
        }
      }
      cachedFiles.clear();
    },
  };
}

export const receiptPdfAdapter = createReceiptPdfAdapter();
