import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, findNodeHandle, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { formatIdr } from "@workshop-pos/core";

import { getRuntime } from "@/src/providers/runtime";
import { useSync } from "@/src/providers/SyncProvider";
import { Button, type PressableHandle } from "@/src/components/ui";
import { Notice } from "@/src/components/forms";
import { ActionBar, ErrorState, FrameHeader, Money, Plate, SectionHeader, Skeleton } from "@/src/ui";
import {
  getQueueItem,
  getReceiptSnapshot,
  markPrinted,
  type QueueRow,
  type ReceiptSnapshot,
} from "@/src/db/repository";
import {
  BluetoothPrinterTransport,
  type PrinterDevice,
} from "@/src/printing/bluetooth-transport";
import { PrinterPicker } from "@/src/printing/PrinterPicker";
import { PrintFailureSheet } from "@/src/printing/PrintFailureSheet";
import { buildLocalReceipt } from "@/src/printing/receipt";
import {
  loadServerReceiptStatus,
  receiptAppearance,
  ReceiptStatusUnverifiedError,
  type ReceiptAppearance,
} from "@/src/printing/receipt-status";
import {
  createReceiptChannels,
  PrinterUnavailableError,
  type ReceiptChannelId,
} from "@/src/printing/sinks";
import { formatWibTimestamp } from "@/src/format";
import { useTheme } from "@/src/theme/ThemeProvider";

/**
 * Receipt preview and output (DESIGN §7.6). The preview is paper-white even in
 * dark mode and scrolls horizontally rather than reflowing 32/48 columns. The
 * thermal path is optional; sharing and PDF never need the internet.
 */

const PAYMENT_LABELS: Record<string, string> = {
  CASH: "Tunai",
  TRANSFER: "Transfer bank",
  QRIS: "QRIS",
};

export default function StrukScreen() {
  const theme = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ clientKey: string; baru?: string }>();
  const clientKey = Array.isArray(params.clientKey) ? params.clientKey[0] : params.clientKey;
  const runtime = getRuntime();
  const { queue, lastSummary } = useSync();
  const [fetched, setFetched] = useState<QueueRow | null>(null);
  const [snapshot, setSnapshot] = useState<ReceiptSnapshot | null>(null);
  const [thermalBusy, setThermalBusy] = useState(false);
  const [fileBusy, setFileBusy] = useState<"PDF" | "SHARE" | null>(null);
  const [failureOpen, setFailureOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [printedCount, setPrintedCount] = useState(0);
  const [serverStatus, setServerStatus] = useState<string | null>(null);
  const [serverPrintCount, setServerPrintCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [outputMessage, setOutputMessage] = useState<string | null>(null);
  const [printerPickerOpen, setPrinterPickerOpen] = useState(false);
  const [printers, setPrinters] = useState<PrinterDevice[]>([]);
  const [printerError, setPrinterError] = useState<string | null>(null);
  const [printerLoading, setPrinterLoading] = useState(false);
  const printButtonRef = useRef<PressableHandle>(null);
  const thermalAttemptRef = useRef(0);
  const loadedKeyRef = useRef<string | null>(null);

  const transport = useMemo(() => new BluetoothPrinterTransport(), []);
  const row = queue.find((entry) => entry.clientKey === clientKey) ?? fetched;

  useEffect(() => {
    if (!clientKey) return;
    let cancelled = false;
    void Promise.all([
      getQueueItem(runtime.db, clientKey),
      getReceiptSnapshot(runtime.db, clientKey),
    ])
      .then(([queueRow, receipt]) => {
        if (cancelled) return;
        setFetched(queueRow);
        setSnapshot(receipt);
        // A background sync tick also refreshes this effect. Reset transient
        // print state only when a different order loads, otherwise a sync
        // would unmount the cancel button or close a failure sheet mid-print.
        if (loadedKeyRef.current !== clientKey) {
          loadedKeyRef.current = clientKey ?? null;
          setPrintedCount(queueRow?.printCount ?? 0);
          setServerStatus(null);
          setServerPrintCount(0);
          setFailureOpen(false);
          setThermalBusy(false);
          setFileBusy(null);
        }
        setLoadError(receipt ? null : "Data struk tidak ditemukan di perangkat ini.");
      })
      .catch(() => {
        if (!cancelled) setLoadError("Struk tidak dapat dibaca dari perangkat.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [clientKey, lastSummary, runtime]);

  const channels = useMemo(() => createReceiptChannels(transport), [transport]);
  const appearance = receiptAppearance({
    localState: row?.state,
    serverStatus,
    localPrintCount: printedCount,
    serverPrintCount,
  });
  const template = useMemo(() => {
    if (!snapshot) return null;
    return buildLocalReceipt(snapshot, {
      syncedOrderNumber: row?.serverOrderNumber ?? null,
      voided: appearance.voided,
      isReprint: appearance.isReprint,
      conflictPending: row?.state === "CONFLICT",
    });
  }, [
    appearance.isReprint,
    appearance.voided,
    row?.serverOrderNumber,
    row?.state,
    snapshot,
  ]);

  /**
   * A synced order's void status lives on the server. Check it before every
   * output: a back-office void must reprint as DIBATALKAN, and an unchecked
   * status fails closed instead of printing a paid copy (H6).
   */
  async function verifiedAppearance(): Promise<ReceiptAppearance> {
    const local = receiptAppearance({
      localState: row?.state,
      serverStatus,
      localPrintCount: printedCount,
      serverPrintCount,
    });
    if (row?.state === "VOIDED") return local;
    const serverBacked =
      Boolean(row?.serverOrderId) ||
      Boolean(row?.serverOrderNumber) ||
      row?.state === "APPLIED";
    if (!serverBacked) return local;
    if (!row?.serverOrderId) {
      // A server-backed row without its id cannot be checked; never print a
      // possibly unvoided paid copy.
      throw new ReceiptStatusUnverifiedError();
    }
    const server = await loadServerReceiptStatus(runtime.endpoints, row.serverOrderId);
    setServerStatus(server.status);
    setServerPrintCount(server.printCount);
    return receiptAppearance({
      localState: row.state,
      serverStatus: server.status,
      localPrintCount: printedCount,
      serverPrintCount: server.printCount,
    });
  }

  async function output(channelId: ReceiptChannelId) {
    if (!clientKey || !snapshot || !template) return;
    const isThermal = channelId === "THERMAL";
    if (isThermal ? thermalBusy : fileBusy !== null) return;

    const attempt = isThermal ? thermalAttemptRef.current + 1 : null;
    if (isThermal) {
      thermalAttemptRef.current = attempt ?? 0;
      setThermalBusy(true);
    } else {
      setFileBusy(channelId);
    }
    setError(null);
    setOutputMessage(null);

    try {
      const resolved = await verifiedAppearance();
      if (attempt !== null && attempt !== thermalAttemptRef.current) return;
      const active = buildLocalReceipt(snapshot, {
        syncedOrderNumber: row?.serverOrderNumber ?? null,
        voided: resolved.voided,
        isReprint: resolved.isReprint,
        conflictPending: row?.state === "CONFLICT",
      });
      const channel = channels.find((entry) => entry.id === channelId);
      if (!channel) throw new Error("Saluran struk tidak tersedia.");
      await channel.run(
        active,
        row?.serverOrderNumber ?? snapshot.localNumber ?? "struk",
      );
      if (attempt !== null && attempt !== thermalAttemptRef.current) return;
      const count = await markPrinted(runtime.db, clientKey);
      setPrintedCount(count);
      setOutputMessage(
        channelId === "PDF"
          ? "Struk disimpan/dibagikan sebagai PDF."
          : channelId === "SHARE"
            ? "Struk dibagikan."
            : "Struk dikirim ke printer.",
      );
    } catch (caught) {
      if (attempt !== null && attempt !== thermalAttemptRef.current) return;
      if (caught instanceof ReceiptStatusUnverifiedError) {
        setError(caught.message);
      } else if (caught instanceof PrinterUnavailableError) {
        if (channelId === "THERMAL") {
          setError(caught.message);
          // Only a transport failure opens the printer sheet; setup messages
          // ("Pilih printer…", "hanya Android") stay inline.
          setFailureOpen(caught.message === "Printer tidak terhubung.");
        } else {
          setError(caught.message);
        }
      } else {
        setError(caught instanceof Error ? caught.message : "Struk gagal dibuat.");
      }
    } finally {
      if (isThermal) {
        if (attempt === thermalAttemptRef.current) setThermalBusy(false);
      } else {
        setFileBusy(null);
      }
    }
  }

  function cancelThermal() {
    // Invalidate the in-flight attempt, close the SPP socket, and release the
    // action bar immediately; fallback actions stay usable (H5).
    thermalAttemptRef.current += 1;
    transport.cancel();
    setThermalBusy(false);
    setOutputMessage(
      "Pencetakan dibatalkan. Gunakan Simpan PDF atau Bagikan struk bila perlu.",
    );
  }

  async function loadPrinters() {
    setPrinterError(null);
    setPrinterLoading(true);
    try {
      const devices = await transport.listPrinters();
      setPrinters(devices);
      setPrinterPickerOpen(true);
    } catch (caught) {
      setPrinters([]);
      setPrinterError(
        caught instanceof PrinterUnavailableError
          ? `${caught.message} Gunakan Simpan PDF atau Bagikan struk sebagai gantinya.`
          : "Daftar printer tidak dapat dibaca.",
      );
      setPrinterPickerOpen(true);
    } finally {
      setPrinterLoading(false);
    }
  }

  function closePrinterPicker() {
    setPrinterPickerOpen(false);
    // Return accessibility focus to the control that opened the sheet.
    setTimeout(() => {
      const node = findNodeHandle(printButtonRef.current);
      if (node) AccessibilityInfo.setAccessibilityFocus(node);
    }, 250);
  }

  async function selectPrinter(printer: PrinterDevice) {
    transport.selectPrinter(printer);
    closePrinterPicker();
    await output("THERMAL");
  }

  if (loading) {
    return (
      <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: theme.color.surface.canvas }}>
        <FrameHeader title="Struk" onBack={() => router.back()} />
        <View style={{ padding: theme.spacing[16] }}>
          <Skeleton lines={6} height={24} label="Memuat struk…" />
        </View>
      </SafeAreaView>
    );
  }

  if (!snapshot || !clientKey) {
    return (
      <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: theme.color.surface.canvas }}>
        <FrameHeader title="Struk" onBack={() => router.back()} />
        <View style={{ padding: theme.spacing[16] }}>
          <ErrorState
            body={loadError ?? "Data struk tidak ditemukan di perangkat ini."}
            action={
              <Button
                label="Coba lagi"
                variant="secondary"
                onPress={() => router.replace(`/jual/struk/${clientKey ?? ""}`)}
              />
            }
          />
        </View>
      </SafeAreaView>
    );
  }

  const isNew = params.baru === "1";
  const synced = Boolean(row?.serverOrderNumber);
  const change = BigInt(snapshot.changeTotal);
  const paperWidth = template?.columns === 48 ? 80 : 58;

  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: theme.color.surface.canvas }}>
      <FrameHeader
        title={synced ? `Struk ${row?.serverOrderNumber ?? ""}`.trim() : "Struk lokal"}
        subtitle={snapshot.outletName}
        onBack={() => router.back()}
      />
      <ScrollView contentContainerStyle={{ padding: theme.spacing[16], gap: theme.spacing[12] }}>
        {isNew ? (
          <Notice
            tone="success"
            title="Pembayaran berhasil"
            message={
              change > 0n
                ? `Kembalian ${formatIdr(change)}. Transaksi tersimpan di perangkat.`
                : "Transaksi tersimpan di perangkat."
            }
          />
        ) : null}
        {!synced ? (
          <Notice
            tone="warning"
            message={
              row?.state === "CONFLICT"
                ? "Transaksi ini menunggu keputusan konflik. Struk lokal tetap sah sebagai bukti pembayaran."
                : "Struk ini belum tersinkron ke server. Nomor transaksi final akan muncul setelah sinkronisasi."
            }
            action={
              row?.state === "CONFLICT" ? (
                <Button
                  label="Buka konflik"
                  variant="secondary"
                  onPress={() => router.push(`/konflik/${clientKey}`)}
                />
              ) : null
            }
          />
        ) : null}

        {row?.notices.map((notice, index) => (
          <Notice
            key={`${notice.code}-${index}`}
            tone={notice.code === "PRICE_CHANGED" ? "warning" : "info"}
            title={
              notice.code === "PRICE_CHANGED"
                ? "Harga katalog berubah"
                : notice.code === "CASH_REPORTING"
                  ? "Ditandai untuk laporan harian"
                  : undefined
            }
            message={notice.message}
          />
        ))}
        {outputMessage ? (
          <Notice tone="success" message={outputMessage} />
        ) : null}
        {error ? <Notice tone="danger" message={error} /> : null}

        <View
          style={{
            backgroundColor: theme.color.surface.frame,
            padding: theme.spacing[16],
            gap: theme.spacing[8],
          }}
        >
          <Text style={[theme.type("caption.sm"), { color: theme.color.text.mutedOnFrame }]}>
            Pembayaran tersimpan
          </Text>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: theme.spacing[8] }}>
            <Text style={[theme.type("body.strong"), { color: theme.color.text.onFrame }]}>
              Total
            </Text>
            <Money value={BigInt(snapshot.total)} size="title.page" color={theme.color.text.onFrame} />
          </View>
          {change > 0n ? (
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: theme.spacing[8] }}>
              <Text style={[theme.type("body"), { color: theme.color.text.mutedOnFrame }]}>
                Kembalian
              </Text>
              <Money value={change} size="numeric.lg" color={theme.color.text.onFrame} />
            </View>
          ) : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing[4], alignItems: "center" }}>
            <Text style={[theme.type("caption.sm"), { color: theme.color.text.mutedOnFrame }]}>
              {snapshot.payments
                .map((payment) => PAYMENT_LABELS[payment.method] ?? payment.method)
                .join(" · ") || "Pembayaran"}{" "}
              ·{" "}
              {formatWibTimestamp(snapshot.deviceRecordedAt)}
            </Text>
            {snapshot.vehiclePlate ? (
              <Plate value={snapshot.vehiclePlate} size="mono" color={theme.color.text.onFrame} />
            ) : null}
          </View>
        </View>

        <SectionHeader
          right={
            <Text style={[theme.type("caption.sm"), { color: theme.color.text.muted }]}>
              {paperWidth} mm · {template?.columns ?? 32} kolom
            </Text>
          }
        >
          Pratinjau struk
        </SectionHeader>
        <View
          style={{
            backgroundColor: theme.color.surface.paper,
            padding: theme.spacing[8],
            borderWidth: 1,
            borderColor: theme.color.border.default,
            borderRadius: theme.radius.md,
          }}
        >
          <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ padding: theme.spacing[8] }}>
            <Text style={[theme.type("receipt"), { color: theme.color.text.paperInk }]}>
              {template?.rows.join("\n") ?? ""}
            </Text>
          </ScrollView>
        </View>

        <Text style={[theme.type("caption"), { color: theme.color.text.muted }]}>
          {printedCount > 0
            ? `Sudah dicetak/dibagikan ${printedCount} kali; salinan berikutnya diberi tanda SALINAN.`
            : "Salinan pertama tidak diberi tanda SALINAN."}
        </Text>
      </ScrollView>
      <PrinterPicker
        visible={printerPickerOpen}
        printers={printers}
        loading={printerLoading}
        busy={false}
        error={printerError}
        onSelect={(printer) => void selectPrinter(printer)}
        onClose={closePrinterPicker}
        onRefresh={() => void loadPrinters()}
      />
      <PrintFailureSheet
        visible={failureOpen}
        message={error ?? "Printer tidak terhubung."}
        busy={fileBusy}
        onRetry={() => {
          setFailureOpen(false);
          void output("THERMAL");
        }}
        onPdf={() => {
          setFailureOpen(false);
          void output("PDF");
        }}
        onShare={() => {
          setFailureOpen(false);
          void output("SHARE");
        }}
        onClose={() => setFailureOpen(false)}
      />
      <ActionBar>
        <Button
          label={
            thermalBusy
              ? "Mencetak…"
              : printerLoading
                ? "Mencari printer…"
                : "Cetak struk"
          }
          onPress={() => void loadPrinters()}
          loading={printerLoading || thermalBusy}
          disabled={thermalBusy}
          buttonRef={printButtonRef}
        />
        {thermalBusy ? (
          <Button label="Batalkan pencetakan" variant="ghost" onPress={cancelThermal} />
        ) : null}
        <View style={{ flexDirection: "row", gap: theme.spacing[8] }}>
          <Button
            label={fileBusy === "SHARE" ? "Membagikan…" : "Bagikan struk"}
            variant="secondary"
            onPress={() => void output("SHARE")}
            loading={fileBusy === "SHARE"}
            disabled={fileBusy !== null && fileBusy !== "SHARE"}
            style={{ flex: 1 }}
          />
          <Button
            label={fileBusy === "PDF" ? "Menyimpan…" : "Simpan PDF"}
            variant="secondary"
            onPress={() => void output("PDF")}
            loading={fileBusy === "PDF"}
            disabled={fileBusy !== null && fileBusy !== "PDF"}
            style={{ flex: 1 }}
          />
        </View>
      </ActionBar>
    </SafeAreaView>
  );
}
