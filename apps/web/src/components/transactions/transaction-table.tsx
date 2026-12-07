import Link from "next/link";
import type { TransactionListItem } from "@workshop/contracts";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { messages } from "@/lib/messages";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PaymentStatusBadge, TransactionStatusBadge } from "./transaction-status-badge";

export function TransactionTable({ transactions }: { transactions: TransactionListItem[] }) {
  return (
    <Table>
      <TableCaption>{messages.transactions.list.caption}</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>{messages.transactions.list.invoice}</TableHead>
          <TableHead>{messages.transactions.list.date}</TableHead>
          <TableHead>{messages.transactions.list.customer}</TableHead>
          <TableHead>{messages.transactions.list.vehicle}</TableHead>
          <TableHead className="text-right">{messages.transactions.list.odometer}</TableHead>
          <TableHead className="text-right">{messages.transactions.list.total}</TableHead>
          <TableHead>{messages.transactions.list.status}</TableHead>
          <TableHead>{messages.transactions.list.payment}</TableHead>
          <TableHead className="text-right">{messages.transactions.list.action}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {transactions.map((transaction) => {
          const makeModel = [transaction.vehicle.make, transaction.vehicle.model]
            .filter(Boolean)
            .join(" ");
          return (
            <TableRow key={transaction.id}>
              <TableCell className="whitespace-nowrap font-medium">
                <Link
                  href={`/transactions/${transaction.id}`}
                  className="underline-offset-4 hover:underline"
                >
                  {transaction.invoiceNumber}
                </Link>
              </TableCell>
              <TableCell className="whitespace-nowrap text-muted-foreground">
                {formatDate(transaction.createdAt)}
              </TableCell>
              <TableCell className="font-medium">{transaction.customer.name}</TableCell>
              <TableCell>
                <span className="block font-medium tabular-nums">
                  {transaction.vehicle.plateNumber}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {makeModel || messages.common.notAvailable}
                </span>
              </TableCell>
              <TableCell className="text-right tabular-nums text-muted-foreground">
                {transaction.odometer === null
                  ? messages.common.notAvailable
                  : `${formatNumber(transaction.odometer)} ${messages.transactions.list.odometerUnit}`}
              </TableCell>
              <TableCell className="text-right font-medium tabular-nums">
                {formatMoney(transaction.total)}
              </TableCell>
              <TableCell>
                <TransactionStatusBadge status={transaction.status} />
              </TableCell>
              <TableCell>
                <PaymentStatusBadge
                  status={transaction.paymentStatus}
                  voided={transaction.status === "void"}
                />
              </TableCell>
              <TableCell className="text-right">
                <Button asChild variant="outline" size="sm">
                  <Link href={`/transactions/${transaction.id}`}>
                    {messages.transactions.list.open}
                  </Link>
                </Button>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
