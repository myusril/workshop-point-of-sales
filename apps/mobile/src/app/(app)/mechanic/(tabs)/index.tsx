import { useMemo } from "react";
import { RefreshControl, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, ButtonText } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { HStack } from "@/components/ui/hstack";
import { Spinner } from "@/components/ui/spinner";
import { Text } from "@/components/ui/text";
import { VStack } from "@/components/ui/vstack";
import { EmptyState, ErrorState } from "@/components/app/screen";
import { useOutlet } from "@/features/outlet/outlet-context";
import { useMechanicWorkload } from "@/features/till/queries";
import { formatDateShortWib, formatDateWib, lastDaysRange } from "@/features/till/format";
import { formatReceiptQuantity } from "@/features/printing/receipt-builder";
import { ApiRequestError } from "@/lib/api-client";

export default function MechanicHomeRoute() {
  const { outlet, outlets, selectOutlet } = useOutlet();
  const range = useMemo(() => lastDaysRange(30), []);
  const workload = useMechanicWorkload(outlet?.id ?? null, range);

  const firstPage = workload.data?.pages[0];
  const profileBlocked =
    workload.error instanceof ApiRequestError &&
    (workload.error.code === "MECHANIC_PROFILE_NOT_FOUND" ||
      workload.error.code === "MECHANIC_PROFILE_AMBIGUOUS");

  const rows =
    workload.data?.pages.flatMap((page) => (page.data.mode === "self" ? page.data.rows : [])) ?? [];
  const summary = firstPage?.data.mode === "self" ? firstPage.data.summary : null;
  const mechanic = firstPage?.data.mode === "self" ? firstPage.data.mechanic : null;

  const groups: { date: string; rows: typeof rows }[] = [];
  for (const row of rows) {
    const date = formatDateShortWib(row.transactionDate);
    const last = groups[groups.length - 1];
    if (last && last.date === date) {
      last.rows.push(row);
    } else {
      groups.push({ date, rows: [row] });
    }
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="grow gap-4 px-4 py-4"
        refreshControl={
          <RefreshControl
            refreshing={workload.isRefetching && !workload.isFetchingNextPage}
            onRefresh={() => {
              void workload.refetch();
            }}
          />
        }
      >
        <VStack space="xs">
          <Text className="text-2xl font-bold text-foreground">Tugas Saya</Text>
          <Text className="text-sm text-muted-foreground">
            {mechanic?.name ? `${mechanic.name} · ` : ""}
            {range.from} s.d. {range.to}
          </Text>
          <Text className="text-xs text-muted-foreground">
            Buka lewat tab Kendaraan untuk detail.
          </Text>
        </VStack>

        {outlets.length > 1 ? (
          <VStack space="sm">
            <Text className="text-sm font-medium text-muted-foreground">Ganti outlet</Text>
            <HStack space="xs" className="flex-wrap gap-2">
              {outlets.map((item) => (
                <Button
                  key={item.id}
                  variant={item.id === outlet?.id ? "default" : "outline"}
                  className="min-h-[48px]"
                  onPress={() => selectOutlet(item.id)}
                  accessibilityState={{ selected: item.id === outlet?.id }}
                >
                  <ButtonText>{item.name}</ButtonText>
                </Button>
              ))}
            </HStack>
          </VStack>
        ) : null}

        {profileBlocked ? (
          <ErrorState message="Profil mekanik belum terhubung. Hubungi Admin." />
        ) : workload.isPending ? (
          <VStack className="items-center py-10">
            <Spinner />
          </VStack>
        ) : workload.isError ? (
          <ErrorState message="Gagal memuat tugas." onRetry={() => workload.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState
            message="Belum ada tugas pada 30 hari terakhir."
            illustration="empty-no-data"
          />
        ) : (
          <>
            <Card className="gap-2 rounded-2xl p-4">
              <HStack className="justify-between">
                <Text className="text-sm text-muted-foreground">Jumlah baris</Text>
                <Text className="text-sm font-semibold text-card-foreground">
                  {summary?.lineCount ?? rows.length}
                </Text>
              </HStack>
              <HStack className="justify-between">
                <Text className="text-sm text-muted-foreground">Total kuantitas</Text>
                <Text className="text-sm font-semibold text-card-foreground">
                  {summary ? formatReceiptQuantity(summary.quantity) : "—"}
                </Text>
              </HStack>
            </Card>

            {groups.map((group) => (
              <VStack key={group.date} space="sm">
                <Text className="text-sm font-semibold text-foreground">{group.date}</Text>
                {group.rows.map((row, index) => (
                  <Card
                    key={`${row.invoiceNumber}-${row.transactionDate}-${index}`}
                    className="gap-0 rounded-xl p-4"
                  >
                    <VStack space="xs">
                      <HStack className="justify-between">
                        <Text className="text-base font-semibold text-card-foreground">
                          {row.invoiceNumber}
                        </Text>
                        <Text className="text-xs text-muted-foreground">
                          {formatDateWib(row.transactionDate)}
                        </Text>
                      </HStack>
                      <Text className="text-sm text-card-foreground">
                        {row.description ?? "Pekerjaan"}
                      </Text>
                      <HStack className="justify-between">
                        <Text className="text-xs text-muted-foreground">
                          Qty {formatReceiptQuantity(row.quantity)}
                        </Text>
                        <Text className="text-xs font-semibold text-muted-foreground">
                          {row.status === "void" ? "VOID" : "Final"}
                        </Text>
                      </HStack>
                    </VStack>
                  </Card>
                ))}
              </VStack>
            ))}

            {workload.hasNextPage ? (
              <Button
                variant="outline"
                className="h-11"
                disabled={workload.isFetchingNextPage}
                onPress={() => void workload.fetchNextPage()}
              >
                <ButtonText>{workload.isFetchingNextPage ? "Memuat…" : "Muat lagi"}</ButtonText>
              </Button>
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
