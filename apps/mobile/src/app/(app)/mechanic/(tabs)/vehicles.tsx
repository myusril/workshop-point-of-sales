import { router } from "expo-router";
import { useState } from "react";
import { FlatList } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, ButtonText } from "@/components/ui/button";
import { Input, InputField } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Text } from "@/components/ui/text";
import { VStack } from "@/components/ui/vstack";
import { EmptyState, ErrorState } from "@/components/app/screen";
import { useOutlet } from "@/features/outlet/outlet-context";
import { useVehicles } from "@/features/till/queries";
import { useDebouncedValue } from "@/lib/hooks";

export default function MechanicVehiclesRoute() {
  const { outlet } = useOutlet();
  const [query, setQuery] = useState("");
  const debounced = useDebouncedValue(query, 300);
  const vehicles = useVehicles(outlet?.id ?? null, null, debounced);

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
      <FlatList
        className="flex-1 bg-background"
        contentContainerClassName="gap-3 px-4 py-4"
        data={vehicles.data?.data ?? []}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <VStack space="sm" className="gap-3">
            <Text className="text-2xl font-bold text-foreground">Kendaraan</Text>
            <Input>
              <InputField
                accessibilityLabel="Cari kendaraan"
                placeholder="Cari nomor polisi"
                value={query}
                onChangeText={setQuery}
                autoCapitalize="characters"
                autoCorrect={false}
              />
            </Input>
            {vehicles.isError ? (
              <ErrorState message="Gagal memuat kendaraan." onRetry={() => vehicles.refetch()} />
            ) : null}
          </VStack>
        }
        ListEmptyComponent={
          vehicles.isPending ? (
            <VStack className="items-center py-10">
              <Spinner />
            </VStack>
          ) : vehicles.isError ? undefined : (
            <EmptyState message="Belum ada data." illustration="empty-no-data" />
          )
        }
        renderItem={({ item }) => (
          <Button
            variant="outline"
            className="min-h-14 justify-start"
            onPress={() =>
              router.push({
                pathname: "/mechanic/vehicles/[id]",
                params: { id: item.id },
              })
            }
          >
            <VStack space="xs" className="items-start">
              <ButtonText>{item.plateNumber}</ButtonText>
              <Text className="text-xs text-muted-foreground">
                {[item.make, item.model].filter(Boolean).join(" ") || "—"} · {item.customer.name}
              </Text>
            </VStack>
          </Button>
        )}
      />
    </SafeAreaView>
  );
}
