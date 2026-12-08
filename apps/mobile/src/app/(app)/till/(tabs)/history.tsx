import { router } from "expo-router";
import { useState } from "react";
import { FlatList, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { PaymentStatus } from "@workshop/contracts";
import { Box } from "@/components/ui/box";
import { Button, ButtonText } from "@/components/ui/button";
import { Input, InputField } from "@/components/ui/input";
import { HStack } from "@/components/ui/hstack";
import { Spinner } from "@/components/ui/spinner";
import { Text } from "@/components/ui/text";
import { VStack } from "@/components/ui/vstack";
import { EmptyState, ErrorState } from "@/components/app/screen";
import { useOutlet } from "@/features/outlet/outlet-context";
import { flattenPages, useTransactionsInfinite } from "@/features/till/queries";
import { TransactionRow } from "@/features/till/transaction-row";
import { useDebouncedValue } from "@/lib/hooks";

const FILTERS: { value: PaymentStatus | "all"; label: string }[] = [
  { value: "all", label: "Semua" },
  { value: "unpaid", label: "Belum bayar" },
  { value: "partial", label: "Sebagian" },
  { value: "paid", label: "Lunas" },
];

export default function TillHistoryRoute() {
  const { outlet } = useOutlet();
  const [query, setQuery] = useState("");
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus | "all">("all");
  const debouncedQuery = useDebouncedValue(query, 300);
  const transactions = useTransactionsInfinite(outlet?.id ?? null, {
    q: debouncedQuery,
    paymentStatus,
  });
  const rows = flattenPages(transactions.data?.pages);

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
      <FlatList
        className="flex-1 bg-background"
        contentContainerClassName="gap-3 px-4 py-4"
        data={rows}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={transactions.isRefetching && !transactions.isFetchingNextPage}
            onRefresh={() => {
              void transactions.refetch();
            }}
          />
        }
        ListHeaderComponent={
          <VStack space="sm" className="gap-3">
            <Text className="text-2xl font-bold text-foreground">Riwayat</Text>
            <Input>
              <InputField
                accessibilityLabel="Cari transaksi"
                placeholder="Cari invoice, pelanggan, atau plat"
                value={query}
                onChangeText={setQuery}
                autoCapitalize="none"
                autoCorrect={false}
              />
            </Input>
            <HStack space="xs" className="flex-wrap gap-2">
              {FILTERS.map((filter) => (
                <Button
                  key={filter.value}
                  size="sm"
                  variant={paymentStatus === filter.value ? "default" : "outline"}
                  className="h-9"
                  onPress={() => setPaymentStatus(filter.value)}
                  accessibilityState={{ selected: paymentStatus === filter.value }}
                >
                  <ButtonText>{filter.label}</ButtonText>
                </Button>
              ))}
            </HStack>
            {transactions.isError && rows.length === 0 ? (
              <ErrorState
                message="Gagal memuat riwayat transaksi."
                onRetry={() => transactions.refetch()}
              />
            ) : null}
          </VStack>
        }
        ListEmptyComponent={
          transactions.isPending ? (
            <VStack className="items-center py-10">
              <Spinner />
            </VStack>
          ) : transactions.isError ? undefined : (
            <EmptyState message="Belum ada data." illustration="empty-no-data" />
          )
        }
        renderItem={({ item }) => (
          <Box className="pb-1">
            <TransactionRow
              transaction={item}
              onPress={() =>
                router.push({
                  pathname: "/till/transactions/[id]",
                  params: { id: item.id },
                })
              }
            />
          </Box>
        )}
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (transactions.hasNextPage && !transactions.isFetchingNextPage) {
            void transactions.fetchNextPage();
          }
        }}
        ListFooterComponent={
          transactions.isFetchingNextPage ? (
            <VStack className="items-center py-4">
              <Spinner />
            </VStack>
          ) : undefined
        }
      />
    </SafeAreaView>
  );
}
