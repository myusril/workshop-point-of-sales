"use client";

import { Download } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { buttonVariants } from "@/components/ui/button";

interface ReportExportButtonProps {
  href: string;
  outletName: string;
  /** Bahasa report label, e.g. "Penjualan harian". */
  reportLabel: string;
}

type ExportState = "idle" | "pending" | "success" | "error";

function filenameFromDisposition(header: string | null): string | null {
  if (!header) return null;
  const match = /filename="?([^";]+)"?/i.exec(header);
  return match?.[1]?.trim() || null;
}

/**
 * CSV download for exactly one active outlet. It fetches the file so the button
 * can announce pending, success, and failure instead of a silent download; the
 * accessible name names the outlet, and the server still enforces the role.
 */
export function ReportExportButton({
  href,
  outletName,
  reportLabel,
}: ReportExportButtonProps) {
  const [state, setState] = useState<ExportState>("idle");
  const [downloaded, setDownloaded] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const pending = state === "pending";

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    [],
  );

  async function download() {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setState("pending");
    setDownloaded(null);
    setErrorMessage(null);
    try {
      const response = await fetch(href, {
        credentials: "same-origin",
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const blob = await response.blob();
      const filename =
        filenameFromDisposition(response.headers.get("content-disposition")) ??
        "laporan.csv";
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setDownloaded(filename);
      setState("success");
    } catch {
      if (controller.signal.aborted) return;
      setState("error");
      setErrorMessage(
        `CSV ${reportLabel} untuk ${outletName} tidak dapat dibuat. Coba lagi.`,
      );
    }
  }

  return (
    <div className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        className={buttonVariants({ variant: "secondary" })}
        onClick={download}
        disabled={pending}
        aria-busy={pending}
        aria-label={`Unduh CSV ${reportLabel} untuk ${outletName}`}
      >
        <Download aria-hidden="true" />
        Unduh CSV
      </button>
      <span
        role="status"
        aria-live="polite"
        className="min-w-0 text-sm text-ink [overflow-wrap:anywhere]"
      >
        {pending
          ? `Menyiapkan CSV ${reportLabel} untuk ${outletName}…`
          : downloaded
            ? `CSV ${reportLabel} untuk ${outletName} diunduh: ${downloaded}`
            : null}
      </span>
      {errorMessage ? (
        <span role="alert" className="bo-field__error">
          {errorMessage}
        </span>
      ) : null}
    </div>
  );
}
