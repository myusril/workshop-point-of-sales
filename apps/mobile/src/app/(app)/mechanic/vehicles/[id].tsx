import { router, useLocalSearchParams } from "expo-router";
import { ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, ButtonText } from "@/components/ui/button";
import { HStack } from "@/components/ui/hstack";
import { Spinner } from "@/components/ui/spinner";
import { Text } from "@/components/ui/text";
import { VStack } from "@/components/ui/vstack";
import { EmptyState, ErrorState } from "@/components/app/screen";
import { useOutlet } from "@/features/outlet/outlet-context";
import { useMechanicVehicleHistory } from "@/features/till/queries";
import { formatDateWib } from "@/features/till/format";
import { formatReceiptQuantity } from "@/features/printing/receipt-builder";

export default function MechanicVehicleHistoryRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { outlet } = useOutlet();
  const history = useMechanicVehicleHistory(outlet?.id ?? null, id ?? null);
  const rows = history.data?.pages.flatMap((page) => page.data) ?? [];

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
      <ScrollView className="flex-1 bg-background" contentContainerClassName="grow gap-4 px-4 py-4">
        <HStack className="items-center justify-between">
          <Text className="text-2xl font-bold text-foreground">Riwayat Kendaraan</Text>
          <Button variant="ghost" className="h-9" onPress={() => router.back()}>
            <ButtonText>Kembali</ButtonText>
          </Button>
        </HStack>

        {history.isPending ? (
          <VStack className="items-center py-10">
            <Spinner />
          </VStack>
        ) : history.isError ? (
          <ErrorState message="Gagal memuat riwayat." onRetry={() => history.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState message="Belum ada riwayat pekerjaan." illustration="empty-no-data" />
        ) : (
          rows.map((item) => (
            <Button
              key={item.id}
              variant="outline"
              className="min-h-16 justify-start"
              onPress={() =>
                router.push({
                  pathname: "/mechanic/transactions/[id]",
                  params: { id: item.id },
                })
              }
            >
              <VStack space="xs" className="items-start">
                <HStack className="justify-between">
                  <Text className="text-base font-semibold text-foreground">
                    {item.invoiceNumber}
                  </Text>
                  <Text className="text-xs text-muted-foreground">
                    {formatDateWib(item.createdAt)}
                  </Text>
                </HStack>
                <Text className="text-sm text-muted-foreground">
                  {item.vehicle.plateNumber}
                  {item.odometer !== null ? ` · ${item.odometer} km` : ""}
                </Text>
                {item.items.map((line) => (
                  <Text key={line.id} className="text-sm text-card-foreground">
                    {line.description ?? "Pekerjaan"} · {formatReceiptQuantity(line.quantity)}
                  </Text>
                ))}
                <Text className="text-xs text-muted-foreground">
                  {item.status === "void" ? "VOID" : "Final"}
                </Text>
              </VStack>
            </Button>
          ))
        )}

        {history.hasNextPage ? (
          <Button
            variant="outline"
            className="h-11"
            disabled={history.isFetchingNextPage}
            onPress={() => void history.fetchNextPage()}
          >
            <ButtonText>{history.isFetchingNextPage ? "Memuat…" : "Muat lagi"}</ButtonText>
          </Button>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
