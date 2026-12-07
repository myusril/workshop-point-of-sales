import { router } from "expo-router";
import { ActivityIndicator, RefreshControl, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Box } from "@/components/ui/box";
import { Button, ButtonText } from "@/components/ui/button";
import { HStack } from "@/components/ui/hstack";
import { Text } from "@/components/ui/text";
import { VStack } from "@/components/ui/vstack";
import { EmptyState, ErrorState } from "@/components/app/screen";
import { useOutlet } from "@/features/outlet/outlet-context";
import { useRecentTransactions } from "@/features/till/queries";
import { TransactionRow } from "@/features/till/transaction-row";
import { usePrinterSettings } from "@/features/printing/hooks";

export default function TillHomeRoute() {
  const { outlet, outlets, selectOutlet } = useOutlet();
  const recent = useRecentTransactions(outlet?.id ?? null, 5);
  const printer = usePrinterSettings();

  const transactions = recent.data?.data ?? [];

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="grow gap-4 px-4 py-4"
        refreshControl={
          <RefreshControl
            refreshing={recent.isRefetching}
            onRefresh={() => {
              void recent.refetch();
            }}
          />
        }
        keyboardShouldPersistTaps="handled"
      >
        <Box className="rounded-2xl border border-border bg-card p-5">
          <VStack space="xs">
            <Text className="text-sm text-muted-foreground">Outlet aktif</Text>
            <Text className="text-xl font-semibold text-card-foreground">
              {outlet?.name ?? "—"}
            </Text>
            <Text className="text-sm text-muted-foreground">{outlet?.code ?? ""}</Text>
          </VStack>
        </Box>

        {outlets.length > 1 ? (
          <VStack space="sm">
            <Text className="text-sm font-medium text-muted-foreground">Ganti outlet</Text>
            <HStack space="xs" className="flex-wrap gap-2">
              {outlets.map((item) => (
                <Button
                  key={item.id}
                  size="sm"
                  variant={item.id === outlet?.id ? "default" : "outline"}
                  className="h-9"
                  onPress={() => selectOutlet(item.id)}
                  accessibilityState={{ selected: item.id === outlet?.id }}
                >
                  <ButtonText>{item.name}</ButtonText>
                </Button>
              ))}
            </HStack>
          </VStack>
        ) : null}

        <VStack space="sm">
          <Text className="text-sm font-medium text-muted-foreground">Printer</Text>
          <Box className="rounded-2xl border border-border bg-card p-4">
            <HStack className="items-center justify-between gap-3">
              <VStack space="xs" className="flex-1">
                <Text className="text-base text-card-foreground">
                  {printer.data
                    ? `${printer.data.deviceName} · ${printer.data.width} mm`
                    : "Belum ada printer dipilih"}
                </Text>
                <Text className="text-xs text-muted-foreground">
                  Printer ESC/POS Bluetooth Classic yang sudah dipasangkan.
                </Text>
              </VStack>
              <Button
                variant="outline"
                className="h-10"
                onPress={() => router.push("/till/settings")}
              >
                <ButtonText>Atur</ButtonText>
              </Button>
            </HStack>
          </Box>
        </VStack>

        <Button
          className="h-14"
          onPress={() => router.push("/till/transactions/new")}
          accessibilityLabel="Transaksi baru"
        >
          <ButtonText className="text-base">Transaksi Baru</ButtonText>
        </Button>

        <HStack className="items-center justify-between">
          <Text className="text-base font-semibold text-foreground">Transaksi terakhir</Text>
          <Button variant="ghost" className="h-9" onPress={() => router.push("/till/history")}>
            <ButtonText>Lihat semua</ButtonText>
          </Button>
        </HStack>

        {recent.isPending ? (
          <VStack className="items-center py-8">
            <ActivityIndicator />
          </VStack>
        ) : recent.isError ? (
          <ErrorState message="Gagal memuat transaksi." onRetry={() => recent.refetch()} />
        ) : transactions.length === 0 ? (
          <EmptyState message="Belum ada transaksi." />
        ) : (
          <VStack space="sm">
            {transactions.map((transaction) => (
              <TransactionRow
                key={transaction.id}
                transaction={transaction}
                onPress={() =>
                  router.push({
                    pathname: "/till/transactions/[id]",
                    params: { id: transaction.id },
                  })
                }
              />
            ))}
          </VStack>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
