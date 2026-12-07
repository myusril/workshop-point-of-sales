import { useCallback, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { OutletDetail, TransactionDetail } from "@workshop/contracts";
import { useAuth } from "@/features/auth/session";
import { buildReceipt } from "@/features/printing/receipt-builder";
import {
  printerAdapter,
  PrintError,
  PRINT_ERROR_MESSAGES,
  type PrintErrorKind,
} from "@/features/printing/printer-adapter";
import { readPrinterSettings, type PrinterSettings } from "@/features/printing/printer-settings";
import {
  receiptPdfAdapter,
  ReceiptPdfError,
  type PdfErrorKind,
} from "@/features/printing/pdf-adapter";

export function usePrinterSettings() {
  return useQuery({
    queryKey: ["printer-settings"],
    queryFn: readPrinterSettings,
    staleTime: Number.POSITIVE_INFINITY,
  });
}

export type PrintStatus =
  | { state: "idle" }
  | { state: "permission" }
  | { state: "discovering" }
  | { state: "printing" }
  | { state: "success" }
  | { state: "failed"; kind: PrintErrorKind; message: string };

export function usePrintReceipt() {
  const [status, setStatus] = useState<PrintStatus>({ state: "idle" });

  const reset = useCallback(() => setStatus({ state: "idle" }), []);

  const print = useCallback(
    async (
      transaction: TransactionDetail,
      outlet: Pick<OutletDetail, "name" | "receiptHeader" | "receiptFooter">,
      settings: PrinterSettings | null,
    ) => {
      if (!settings) {
        setStatus({
          state: "failed",
          kind: "PRINTER_NOT_FOUND",
          message: "Pilih printer terlebih dahulu.",
        });
        return;
      }

      try {
        setStatus({ state: "permission" });
        const permission = await printerAdapter.ensurePermissions();
        if (permission !== "granted") {
          throw new PrintError("PERMISSION_DENIED");
        }

        setStatus({ state: "discovering" });
        const devices = await printerAdapter.listPaired();
        if (devices.length === 0) throw new PrintError("NO_PAIRED_PRINTER");
        const selected = devices.find(
          (device) => device.macAddress.toUpperCase() === settings.macAddress.toUpperCase(),
        );
        if (!selected) throw new PrintError("PRINTER_NOT_FOUND");

        setStatus({ state: "printing" });
        const receipt = buildReceipt({ outlet, transaction, width: settings.width });
        await printerAdapter.print({
          macAddress: settings.macAddress,
          payload: receipt.base64,
          width: settings.width,
        });
        setStatus({ state: "success" });
      } catch (error) {
        const kind = error instanceof PrintError ? error.kind : "PRINT_FAILED";
        setStatus({ state: "failed", kind, message: PRINT_ERROR_MESSAGES[kind] });
      }
    },
    [],
  );

  return { status, print, reset };
}

export type PdfStatus =
  | { state: "idle" }
  | { state: "downloading" }
  | { state: "sharing" }
  | { state: "success" }
  | { state: "failed"; kind: PdfErrorKind; message: string };

export function useReceiptPdf() {
  const { client, token } = useAuth();
  const [status, setStatus] = useState<PdfStatus>({ state: "idle" });

  const reset = useCallback(() => setStatus({ state: "idle" }), []);

  const sharePdf = useCallback(
    async (outletId: string, transaction: TransactionDetail) => {
      if (!token) {
        setStatus({ state: "failed", kind: "unauthorized", message: "Sesi sudah berakhir." });
        return;
      }
      try {
        setStatus({ state: "downloading" });
        const downloaded = await receiptPdfAdapter.download({
          url: client.receiptPdfUrl(outletId, transaction.id),
          token,
          invoiceNumber: transaction.invoiceNumber,
        });
        setStatus({ state: "sharing" });
        await receiptPdfAdapter.share(downloaded);
        setStatus({ state: "success" });
      } catch (error) {
        const kind = error instanceof ReceiptPdfError ? error.kind : "download-failed";
        const message: Record<PdfErrorKind, string> = {
          unauthorized: "Sesi sudah berakhir.",
          forbidden: "Struk tidak dapat diakses.",
          "not-found": "Struk tidak ditemukan.",
          "download-failed": "Gagal mengunduh struk.",
          "sharing-unavailable": "Berbagi tidak tersedia di perangkat ini.",
          "share-failed": "Gagal membagikan struk.",
        };
        setStatus({ state: "failed", kind, message: message[kind] });
      }
    },
    [client, token],
  );

  return { status, sharePdf, reset };
}
