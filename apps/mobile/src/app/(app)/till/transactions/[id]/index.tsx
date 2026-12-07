import { router, useLocalSearchParams } from "expo-router";
import { parseMoney } from "@workshop/domain";
import { Box } from "@/components/ui/box";
import { Button, ButtonText } from "@/components/ui/button";
import { HStack } from "@/components/ui/hstack";
import { Text } from "@/components/ui/text";
import { VStack } from "@/components/ui/vstack";
import { Badge, ErrorState, LoadingState, Screen } from "@/components/app/screen";
import { useOutlet } from "@/features/outlet/outlet-context";
import { useTransaction } from "@/features/till/queries";
import {
  formatDateWib,
  formatIdr,
  formatTaxRate,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_LABEL,
  transactionStatusLabel,
} from "@/features/till/format";
import { formatReceiptQuantity } from "@/features/printing/receipt-builder";

export default function TransactionDetailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { outlet } = useOutlet();
  const transaction = useTransaction(outlet?.id ?? null, id ?? null);

  if (transaction.isPending) {
    return (
      <Screen>
        <LoadingState />
      </Screen>
    );
  }

  if (transaction.isError || !transaction.data) {
    return (
      <Screen>
        <ErrorState message="Gagal memuat transaksi." onRetry={() => transaction.refetch()} />
      </Screen>
    );
  }

  const data = transaction.data;
  const voided = data.status === "void";
  const balance = (() => {
    try {
      return parseMoney(data.balance);
    } catch {
      return 0n;
    }
  })();

  return (
    <Screen>
      <HStack className="items-center justify-between">
        <VStack space="xs">
          <Text className="text-2xl font-bold text-foreground">{data.invoiceNumber}</Text>
          <Text className="text-sm text-muted-foreground">{formatDateWib(data.createdAt)}</Text>
        </VStack>
        <VStack space="xs" className="items-end">
          <Badge label={transactionStatusLabel(data.status)} tone={voided ? "danger" : "success"} />
          <Badge
            label={PAYMENT_STATUS_LABEL[data.paymentStatus] ?? data.paymentStatus}
            tone={data.paymentStatus === "paid" ? "success" : "warning"}
          />
        </VStack>
      </HStack>

      <Box className="rounded-2xl border border-border bg-card p-4">
        <VStack space="xs">
          <Text className="text-base font-semibold text-card-foreground">{data.customer.name}</Text>
          <Text className="text-sm text-muted-foreground">{data.customer.phone}</Text>
          <Text className="text-sm text-muted-foreground">
            {data.vehicle.plateNumber}
            {data.vehicle.make || data.vehicle.model
              ? ` · ${[data.vehicle.make, data.vehicle.model].filter(Boolean).join(" ")}`
              : ""}
          </Text>
          {data.odometer !== null ? (
            <Text className="text-sm text-muted-foreground">Odometer: {data.odometer} km</Text>
          ) : null}
          {data.notes ? <Text className="text-sm text-muted-foreground">{data.notes}</Text> : null}
        </VStack>
      </Box>

      <VStack space="sm">
        <Text className="text-base font-semibold text-foreground">Item</Text>
        {data.items.map((item) => (
          <Box key={item.id} className="rounded-xl border border-border bg-card p-4">
            <VStack space="xs">
              <Text className="text-base text-card-foreground">
                {item.description ??
                  item.part?.name ??
                  (item.lineType === "part" ? "Sparepart" : "Jasa")}
              </Text>
              <HStack className="justify-between">
                <Text className="text-sm text-muted-foreground">
                  {formatReceiptQuantity(item.quantity)} x {formatIdr(item.unitPrice)}
                </Text>
                <Text className="text-sm font-medium text-card-foreground">
                  {formatIdr(item.lineTotal)}
                </Text>
              </HStack>
              {item.lineType === "labour" && item.mechanic ? (
                <Text className="text-xs text-muted-foreground">Mekanik: {item.mechanic.name}</Text>
              ) : null}
            </VStack>
          </Box>
        ))}
      </VStack>

      <Box className="rounded-2xl border border-border bg-card p-4">
        <VStack space="sm">
          <Row label="Subtotal" value={formatIdr(data.subtotal)} />
          {data.discountAmount !== "0.00" && data.discountAmount !== "0" ? (
            <Row label="Diskon" value={`-${formatIdr(data.discountAmount)}`} />
          ) : null}
          <Row
            label={`PPN ${formatTaxRate(data.taxRate)}%${data.taxInclusive ? " termasuk" : ""}`}
            value={formatIdr(data.taxAmount)}
          />
          <Row label="Total" value={formatIdr(data.total)} strong />
          <Row label="Dibayar" value={formatIdr(data.paidAmount)} />
          <Row label="Sisa tagihan" value={formatIdr(data.balance)} strong />
        </VStack>
      </Box>

      <VStack space="sm">
        <Text className="text-base font-semibold text-foreground">Pembayaran</Text>
        {data.payments.length === 0 ? (
          <Text className="text-sm text-muted-foreground">Belum ada pembayaran.</Text>
        ) : (
          data.payments.map((payment) => (
            <Box key={payment.id} className="rounded-xl border border-border bg-card p-4">
              <HStack className="justify-between">
                <VStack space="xs">
                  <Text className="text-base text-card-foreground">
                    {PAYMENT_METHOD_LABEL[payment.method] ?? payment.method}
                    {payment.voidedAt ? " (VOID)" : ""}
                  </Text>
                  <Text className="text-xs text-muted-foreground">
                    {formatDateWib(payment.paidAt)}
                  </Text>
                </VStack>
                <VStack space="xs" className="items-end">
                  <Text className="text-base font-medium text-card-foreground">
                    {formatIdr(payment.amount)}
                  </Text>
                  {payment.changeAmount !== null ? (
                    <Text className="text-xs text-muted-foreground">
                      Kembali {formatIdr(payment.changeAmount)}
                    </Text>
                  ) : null}
                </VStack>
              </HStack>
            </Box>
          ))
        )}
      </VStack>

      <VStack space="sm">
        {data.status === "final" && balance > 0n ? (
          <Button
            className="h-12"
            onPress={() =>
              router.push({
                pathname: "/till/transactions/[id]/pay",
                params: { id: data.id },
              })
            }
          >
            <ButtonText>Bayar</ButtonText>
          </Button>
        ) : null}
        <Button
          variant="outline"
          className="h-12"
          onPress={() =>
            router.push({
              pathname: "/till/transactions/[id]/receipt",
              params: { id: data.id, mode: "print" },
            })
          }
        >
          <ButtonText>Cetak Bluetooth</ButtonText>
        </Button>
        <Button
          variant="outline"
          className="h-12"
          onPress={() =>
            router.push({
              pathname: "/till/transactions/[id]/receipt",
              params: { id: data.id, mode: "pdf" },
            })
          }
        >
          <ButtonText>PDF / Bagikan</ButtonText>
        </Button>
      </VStack>
    </Screen>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <HStack className="justify-between">
      <Text
        className={`text-sm ${strong ? "font-semibold text-foreground" : "text-muted-foreground"}`}
      >
        {label}
      </Text>
      <Text
        className={`text-sm ${strong ? "font-semibold text-foreground" : "text-card-foreground"}`}
      >
        {value}
      </Text>
    </HStack>
  );
}
