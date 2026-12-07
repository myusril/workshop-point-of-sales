import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Box } from "@/components/ui/box";
import { Button, ButtonText } from "@/components/ui/button";
import { HStack } from "@/components/ui/hstack";
import { Text } from "@/components/ui/text";
import { VStack } from "@/components/ui/vstack";
import { ErrorState } from "@/components/app/screen";
import { useOutlet } from "@/features/outlet/outlet-context";
import { useMechanicTransaction } from "@/features/till/queries";
import { formatDateWib } from "@/features/till/format";
import { formatReceiptQuantity } from "@/features/printing/receipt-builder";

export default function MechanicTransactionRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { outlet } = useOutlet();
  const transaction = useMechanicTransaction(outlet?.id ?? null, id ?? null);

  if (transaction.isPending) {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
        <ScrollView className="flex-1 bg-background" contentContainerClassName="grow px-4 py-4">
          <VStack className="items-center py-10">
            <ActivityIndicator />
          </VStack>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (transaction.isError || !transaction.data) {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
        <ScrollView className="flex-1 bg-background" contentContainerClassName="grow px-4 py-4">
          <ErrorState message="Gagal memuat transaksi." onRetry={() => transaction.refetch()} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  const data = transaction.data;

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
      <ScrollView className="flex-1 bg-background" contentContainerClassName="grow gap-4 px-4 py-4">
        <HStack className="items-center justify-between">
          <Text className="text-2xl font-bold text-foreground">{data.invoiceNumber}</Text>
          <Button variant="ghost" className="h-9" onPress={() => router.back()}>
            <ButtonText>Kembali</ButtonText>
          </Button>
        </HStack>

        <Box className="rounded-2xl border border-border bg-card p-4">
          <VStack space="xs">
            <Text className="text-sm text-muted-foreground">{formatDateWib(data.createdAt)}</Text>
            <Text className="text-base font-semibold text-card-foreground">
              {data.vehicle.plateNumber}
            </Text>
            <Text className="text-sm text-muted-foreground">
              {[data.vehicle.make, data.vehicle.model].filter(Boolean).join(" ") || "—"}
            </Text>
            {data.odometer !== null ? (
              <Text className="text-sm text-muted-foreground">Odometer: {data.odometer} km</Text>
            ) : null}
            <Text className="text-sm text-muted-foreground">
              Status: {data.status === "void" ? "VOID" : "Final"}
            </Text>
          </VStack>
        </Box>

        <VStack space="sm">
          <Text className="text-base font-semibold text-foreground">Pekerjaan</Text>
          {data.items.map((item) => (
            <Box key={item.id} className="rounded-xl border border-border bg-card p-4">
              <VStack space="xs">
                <Text className="text-base text-card-foreground">
                  {item.description ?? "Pekerjaan"}
                </Text>
                <Text className="text-sm text-muted-foreground">
                  Qty {formatReceiptQuantity(item.quantity)}
                </Text>
                {item.mechanic ? (
                  <Text className="text-xs text-muted-foreground">
                    Mekanik: {item.mechanic.name}
                  </Text>
                ) : null}
              </VStack>
            </Box>
          ))}
        </VStack>
      </ScrollView>
    </SafeAreaView>
  );
}
