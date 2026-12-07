import { useState } from "react";
import { ActivityIndicator, useColorScheme } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { Box } from "@/components/ui/box";
import { Button, ButtonText } from "@/components/ui/button";
import { HStack } from "@/components/ui/hstack";
import { Text } from "@/components/ui/text";
import { VStack } from "@/components/ui/vstack";
import { ErrorState, Screen } from "@/components/app/screen";
import { useAuth } from "@/features/auth/session";
import { useOutlet } from "@/features/outlet/outlet-context";
import { useOutletDetail } from "@/features/till/queries";
import { usePrinterSettings, usePrintReceipt } from "@/features/printing/hooks";
import {
  printerAdapter,
  PrintError,
  PRINT_ERROR_MESSAGES,
  type PrinterDevice,
} from "@/features/printing/printer-adapter";
import { savePrinterSettings, type PrinterSettings } from "@/features/printing/printer-settings";
import { buildTestReceiptTransaction } from "@/features/printing/test-receipt";
import { LogOut } from "lucide-react-native";

export default function TillSettingsRoute() {
  const colorScheme = useColorScheme();
  const { signOut } = useAuth();
  const { outlet } = useOutlet();
  const outletDetail = useOutletDetail(outlet?.id ?? null);
  const printerSettings = usePrinterSettings();
  const queryClient = useQueryClient();
  const printing = usePrintReceipt();
  const [devices, setDevices] = useState<PrinterDevice[] | null>(null);
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [loadingDevices, setLoadingDevices] = useState(false);
  const iconColor = colorScheme === "dark" ? "#F8FAFC" : "#0F172A";

  const settings = printerSettings.data ?? null;

  async function loadDevices() {
    setLoadingDevices(true);
    setDeviceError(null);
    try {
      const paired = await printerAdapter.listPaired();
      setDevices(paired);
      if (paired.length === 0) setDeviceError(PRINT_ERROR_MESSAGES.NO_PAIRED_PRINTER);
    } catch (error) {
      const kind = error instanceof PrintError ? error.kind : "BLUETOOTH_UNAVAILABLE";
      setDeviceError(PRINT_ERROR_MESSAGES[kind]);
    } finally {
      setLoadingDevices(false);
    }
  }

  async function saveDevice(device: PrinterDevice, width: PrinterSettings["width"]) {
    const next: PrinterSettings = {
      macAddress: device.macAddress,
      deviceName: device.deviceName,
      width,
    };
    await savePrinterSettings(next);
    await queryClient.invalidateQueries({ queryKey: ["printer-settings"] });
  }

  async function changeWidth(width: PrinterSettings["width"]) {
    if (!settings) return;
    const next = { ...settings, width };
    await savePrinterSettings(next);
    await queryClient.invalidateQueries({ queryKey: ["printer-settings"] });
  }

  function testPrint() {
    if (!outlet) return;
    const detail = outletDetail.data;
    const receiptOutlet = detail
      ? detail
      : { name: outlet.name, receiptHeader: null, receiptFooter: null };
    const transaction = buildTestReceiptTransaction({
      id: outlet.id,
      taxRate: outlet.taxRate,
      taxInclusive: outlet.taxInclusive,
    });
    void printing.print(transaction, receiptOutlet, settings);
  }

  return (
    <Screen>
      <VStack space="xs">
        <Text className="text-2xl font-bold text-foreground">Pengaturan</Text>
        <Text className="text-sm text-muted-foreground">
          {outlet?.name} · {outlet?.code}
        </Text>
      </VStack>

      <Box className="rounded-2xl border border-border bg-card p-4">
        <VStack space="xs">
          <Text className="text-sm font-medium text-muted-foreground">Pajak outlet</Text>
          <Text className="text-base text-card-foreground">
            PPN {outlet?.taxRate ?? "—"}% {outlet?.taxInclusive ? "(termasuk)" : "(ditambahkan)"}
          </Text>
        </VStack>
      </Box>

      <VStack space="sm">
        <Text className="text-base font-semibold text-foreground">Printer Bluetooth</Text>
        <Text className="text-sm text-muted-foreground">
          Pasangkan printer lewat Pengaturan Bluetooth Android, lalu pilih di sini. Hanya printer
          ESC/POS Bluetooth Classic yang sudah dipasangkan.
        </Text>
        <Box className="rounded-2xl border border-border bg-card p-4">
          <VStack space="sm">
            <Text className="text-base text-card-foreground">
              {settings
                ? `${settings.deviceName} (${settings.macAddress})`
                : "Belum ada printer dipilih"}
            </Text>
            {settings ? (
              <HStack space="xs" className="gap-2">
                <Button
                  size="sm"
                  className="h-9"
                  variant={settings.width === "58" ? "default" : "outline"}
                  onPress={() => void changeWidth("58")}
                >
                  <ButtonText>58 mm</ButtonText>
                </Button>
                <Button
                  size="sm"
                  className="h-9"
                  variant={settings.width === "80" ? "default" : "outline"}
                  onPress={() => void changeWidth("80")}
                >
                  <ButtonText>80 mm</ButtonText>
                </Button>
              </HStack>
            ) : null}
            <HStack space="xs" className="gap-2">
              <Button
                size="sm"
                variant="outline"
                className="h-9"
                onPress={() => void loadDevices()}
              >
                <ButtonText>{settings ? "Ganti printer" : "Pilih printer"}</ButtonText>
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-9"
                disabled={!settings}
                onPress={testPrint}
              >
                <ButtonText>Cetak uji</ButtonText>
              </Button>
            </HStack>
          </VStack>
        </Box>

        {loadingDevices ? (
          <HStack space="sm" className="items-center">
            <ActivityIndicator />
            <Text className="text-sm text-muted-foreground">Mencari printer terpasang…</Text>
          </HStack>
        ) : null}
        {deviceError ? <ErrorState message={deviceError} /> : null}
        {devices && devices.length > 0 ? (
          <VStack space="sm">
            {devices.map((device) => (
              <Button
                key={device.macAddress}
                variant="outline"
                className="min-h-12 justify-start"
                onPress={() => void saveDevice(device, settings?.width ?? "58")}
              >
                <ButtonText>
                  {device.deviceName} · {device.macAddress}
                </ButtonText>
              </Button>
            ))}
          </VStack>
        ) : null}

        {printing.status.state === "success" ? (
          <Text className="text-sm text-emerald-600">Struk uji terkirim.</Text>
        ) : null}
        {printing.status.state === "failed" ? (
          <ErrorState message={printing.status.message} onRetry={testPrint} />
        ) : null}
      </VStack>

      <Button
        variant="outline"
        className="h-12"
        onPress={() => {
          void signOut();
        }}
        accessibilityLabel="Keluar"
      >
        <LogOut size={18} color={iconColor} />
        <ButtonText>Keluar</ButtonText>
      </Button>
    </Screen>
  );
}
