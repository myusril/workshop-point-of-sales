import type { TransactionListItem } from "@workshop/contracts";
import { StatusBadge } from "@/components/app/screen";
import { Card } from "@/components/ui/card";
import { HStack } from "@/components/ui/hstack";
import { Pressable } from "@/components/ui/pressable";
import { Text } from "@/components/ui/text";
import { VStack } from "@/components/ui/vstack";
import {
  formatDateWib,
  formatIdr,
  PAYMENT_STATUS_LABEL,
  transactionStatusLabel,
} from "@/features/till/format";

export function TransactionRow({
  transaction,
  onPress,
}: {
  transaction: TransactionListItem;
  onPress: () => void;
}) {
  const paid = transaction.paymentStatus === "paid";
  const voided = transaction.status === "void";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Transaksi ${transaction.invoiceNumber}`}
      onPress={onPress}
    >
      <Card className="gap-2 rounded-2xl p-4">
        <HStack className="items-start justify-between gap-3">
          <VStack space="xs" className="flex-1">
            <Text className="text-base font-semibold text-card-foreground">
              {transaction.invoiceNumber}
            </Text>
            <Text className="text-xs text-muted-foreground">
              {formatDateWib(transaction.createdAt)}
            </Text>
          </VStack>
          <VStack space="xs" className="items-end">
            <Text className="text-base font-semibold text-card-foreground">
              {formatIdr(transaction.total)}
            </Text>
            <HStack space="xs">
              <StatusBadge
                label={transactionStatusLabel(transaction.status)}
                tone={voided ? "danger" : "success"}
              />
              <StatusBadge
                label={PAYMENT_STATUS_LABEL[transaction.paymentStatus] ?? transaction.paymentStatus}
                tone={paid ? "success" : "warning"}
              />
            </HStack>
          </VStack>
        </HStack>
        <Text className="text-sm text-muted-foreground">
          {transaction.customer.name} · {transaction.vehicle.plateNumber}
        </Text>
      </Card>
    </Pressable>
  );
}
