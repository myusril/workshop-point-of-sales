import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Linking } from "react-native";
import { CircleAlert } from "lucide-react-native";
import { useQueryClient } from "@tanstack/react-query";
import type { OutletDetail } from "@workshop/contracts";
import { Alert, AlertIcon, AlertText } from "@/components/ui/alert";
import { Button, ButtonText } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { HStack } from "@/components/ui/hstack";
import { Spinner } from "@/components/ui/spinner";
import { Text } from "@/components/ui/text";
import { VStack } from "@/components/ui/vstack";
import { ErrorState, LoadingState, Screen } from "@/components/app/screen";
import { useAuth } from "@/features/auth/session";
import { useOutlet } from "@/features/outlet/outlet-context";
import { useOutletDetail, useTransaction } from "@/features/till/queries";
import { formatIdr } from "@/features/till/format";
import { usePrintReceipt, useReceiptPdf } from "@/features/printing/hooks";
import {
  printerAdapter,
  PrintError,
  PRINT_ERROR_MESSAGES,
} from "@/features/printing/printer-adapter";
import {
  readPrinterSettings,
  savePrinterSettings,
  type PrinterSettings,
} from "@/features/printing/printer-settings";
import type { PrinterDevice } from "@/features/printing/printer-adapter";
import { buildReceiptLines } from "@/features/printing/receipt-builder";

export default function ReceiptRoute() {
  const { id, mode } = useLocalSearchParams<{ id: string; mode?: string }>();
  const { outlet, retryCapability } = useOutlet();
  const { signOut } = useAuth();
  const queryClient = useQueryClient();
  const transaction = useTransaction(outlet?.id ?? null, id ?? null);
  const outletDetail = useOutletDetail(outlet?.id ?? null);
  const printing = usePrintReceipt();
  const pdf = useReceiptPdf();

  const [settings, setSettings] = useState<PrinterSettings | null | undefined>(undefined);
  const [devices, setDevices] = useState<PrinterDevice[] | null>(null);
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [loadingDevices, setLoadingDevices] = useState(false);
  const autoStarted = useRef(false);

  useEffect(() => {
    let cancelled = false;
    void readPrinterSettings().then((value) => {
      if (!cancelled) setSettings(value);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const receiptOutlet = useMemo<Pick<
    OutletDetail,
    "name" | "receiptHeader" | "receiptFooter"
  > | null>(() => {
    if (outletDetail.data) return outletDetail.data;
    if (outletDetail.isError && outlet) {
      return { name: outlet.name, receiptHeader: null, receiptFooter: null };
    }
    return null;
  }, [outletDetail.data, outletDetail.isError, outlet]);

  const data = transaction.data;

  useEffect(() => {
    if (autoStarted.current) return;
    if (!data || settings === undefined) return;
    if (mode === "pdf") {
      autoStarted.current = true;
      if (outlet) void pdf.sharePdf(outlet.id, data);
      return;
    }
    if (!receiptOutlet) return;
    if (mode === "print" && settings) {
      autoStarted.current = true;
      void printing.print(data, receiptOutlet, settings);
    }
  }, [data, receiptOutlet, settings, mode, outlet, pdf, printing]);

  useEffect(() => {
    if (pdf.status.state !== "failed") return;
    if (pdf.status.kind === "unauthorized") {
      void signOut();
    }
    if (pdf.status.kind === "forbidden") {
      retryCapability();
    }
  }, [pdf.status, retryCapability, signOut]);

  async function loadDevices() {
    setLoadingDevices(true);
    setDeviceError(null);
    try {
      const paired = await printerAdapter.listPaired();
      setDevices(paired);
      if (paired.length === 0) {
        setDeviceError(PRINT_ERROR_MESSAGES.NO_PAIRED_PRINTER);
      }
    } catch (error) {
      const kind = error instanceof PrintError ? error.kind : "BLUETOOTH_UNAVAILABLE";
      setDeviceError(PRINT_ERROR_MESSAGES[kind]);
    } finally {
      setLoadingDevices(false);
    }
  }

  async function chooseDevice(device: PrinterDevice, width: PrinterSettings["width"]) {
    const next: PrinterSettings = {
      macAddress: device.macAddress,
      deviceName: device.deviceName,
      width,
    };
    await savePrinterSettings(next);
    setSettings(next);
    await queryClient.invalidateQueries({ queryKey: ["printer-settings"] });
  }

  if (transaction.isPending || settings === undefined) {
    return (
      <Screen>
        <LoadingState />
      </Screen>
    );
  }

  if (transaction.isError || !data) {
    return (
      <Screen>
        <ErrorState message="Gagal memuat struk." onRetry={() => transaction.refetch()} />
      </Screen>
    );
  }

  const width = settings?.width ?? "58";
  const previewLines = receiptOutlet
    ? buildReceiptLines({ outlet: receiptOutlet, transaction: data, width })
    : [];

  return (
    <Screen>
      <VStack space="xs">
        <Text className="text-2xl font-bold text-foreground">Struk</Text>
        <Text className="text-sm text-muted-foreground">
          {data.invoiceNumber} · {formatIdr(data.total)}
          {data.status === "void" ? " · VOID" : ""}
        </Text>
      </VStack>

      <Card className="gap-0 rounded-2xl p-4">
        <VStack space="xs">
          <Text className="text-sm text-muted-foreground">Printer</Text>
          <Text className="text-base text-card-foreground">
            {settings
              ? `${settings.deviceName} · ${settings.width} mm`
              : "Belum ada printer dipilih"}
          </Text>
          <HStack space="xs" className="gap-2">
            <Button size="sm" variant="outline" className="h-9" onPress={() => void loadDevices()}>
              <ButtonText>{settings ? "Ganti printer" : "Pilih printer"}</ButtonText>
            </Button>
            {settings ? (
              <Button
                size="sm"
                variant="outline"
                className="h-9"
                onPress={() =>
                  void chooseDevice(
                    { deviceName: settings.deviceName, macAddress: settings.macAddress },
                    settings.width === "58" ? "80" : "58",
                  )
                }
              >
                <ButtonText>Ubah ke {settings.width === "58" ? "80" : "58"} mm</ButtonText>
              </Button>
            ) : null}
          </HStack>
        </VStack>
      </Card>

      {loadingDevices ? (
        <HStack space="sm" className="items-center">
          <Spinner />
          <Text className="text-sm text-muted-foreground">Mencari printer terpasang…</Text>
        </HStack>
      ) : null}

      {deviceError ? <ErrorState message={deviceError} /> : null}

      {devices && devices.length > 0 ? (
        <VStack space="sm">
          <Text className="text-sm font-medium text-muted-foreground">Printer terpasang</Text>
          {devices.map((device) => (
            <Button
              key={device.macAddress}
              variant="outline"
              className="min-h-12 justify-start"
              onPress={() => void chooseDevice(device, settings?.width ?? "58")}
            >
              <ButtonText>
                {device.deviceName} · {device.macAddress}
              </ButtonText>
            </Button>
          ))}
        </VStack>
      ) : null}

      {printStateView()}

      <VStack space="sm">
        <Button
          className="h-12"
          disabled={
            printing.status.state === "printing" ||
            printing.status.state === "discovering" ||
            !receiptOutlet
          }
          onPress={() => {
            if (!receiptOutlet) return;
            if (!settings) {
              void loadDevices();
              return;
            }
            void printing.print(data, receiptOutlet, settings);
          }}
        >
          <ButtonText>Cetak Bluetooth</ButtonText>
        </Button>
        <Button
          variant="outline"
          className="h-12"
          disabled={pdf.status.state === "downloading" || pdf.status.state === "sharing"}
          onPress={() => {
            if (!outlet) return;
            void pdf.sharePdf(outlet.id, data);
          }}
        >
          <ButtonText>PDF / Bagikan</ButtonText>
        </Button>
        <Button variant="ghost" className="h-10" onPress={() => router.back()}>
          <ButtonText>Kembali</ButtonText>
        </Button>
      </VStack>

      {pdf.status.state === "failed" ? (
        <ErrorState
          message={pdf.status.message}
          onRetry={() => {
            if (outlet) void pdf.sharePdf(outlet.id, data);
          }}
        />
      ) : null}
      {pdf.status.state === "success" ? (
        <Text className="text-sm text-emerald-600">Struk dibagikan.</Text>
      ) : null}

      {previewLines.length > 0 ? (
        <Card className="gap-0 rounded-2xl p-3">
          <Text className="text-xs text-muted-foreground">Pratinjau {width} mm</Text>
          <Text className="mt-2 font-mono text-[10px] leading-3 text-card-foreground">
            {previewLines
              .map((line) => line.replace(/^\[[CL]\]/, "").replace(/<\/?b>/g, ""))
              .join("\n")}
          </Text>
        </Card>
      ) : null}
    </Screen>
  );

  function printStateView() {
    if (!data) return null;
    switch (printing.status.state) {
      case "permission":
        return <Text className="text-sm text-muted-foreground">Memeriksa izin Bluetooth…</Text>;
      case "discovering":
        return <Text className="text-sm text-muted-foreground">Mencari printer…</Text>;
      case "printing":
        return <Text className="text-sm text-muted-foreground">Mengirim struk…</Text>;
      case "success":
        return <Text className="text-sm text-emerald-600">Struk terkirim ke printer.</Text>;
      case "failed":
        return (
          <VStack space="sm">
            <Alert variant="destructive" accessibilityRole="alert">
              <AlertIcon as={CircleAlert} />
              <AlertText>{printing.status.message}</AlertText>
            </Alert>
            <HStack space="xs" className="gap-2">
              <Button
                size="sm"
                variant="outline"
                className="h-9"
                onPress={() => {
                  if (receiptOutlet && settings) void printing.print(data, receiptOutlet, settings);
                }}
              >
                <ButtonText>Coba lagi</ButtonText>
              </Button>
              {printing.status.kind === "PERMISSION_DENIED" ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-9"
                  onPress={() => void Linking.openSettings()}
                >
                  <ButtonText>Buka Pengaturan</ButtonText>
                </Button>
              ) : null}
              <Button
                size="sm"
                className="h-9"
                onPress={() => {
                  if (outlet) void pdf.sharePdf(outlet.id, data);
                }}
              >
                <ButtonText>PDF</ButtonText>
              </Button>
            </HStack>
          </VStack>
        );
      default:
        return null;
    }
  }
}
