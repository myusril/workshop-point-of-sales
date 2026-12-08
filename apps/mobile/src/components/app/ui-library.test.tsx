import { fireEvent, render, screen } from "@testing-library/react-native";
import type { TransactionListItem } from "@workshop/contracts";
import { Badge, BadgeText } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { Text } from "@/components/ui/text";
import { Toast, ToastTitle } from "@/components/ui/toast";
import { TransactionRow } from "@/features/till/transaction-row";

const transaction: TransactionListItem = {
  id: "0f8fad5b-d9cb-469f-a165-70867728950e",
  invoiceNumber: "INV/202612/0001",
  createdAt: "2026-12-07T07:30:00.000Z",
  customer: { id: "31c9a7c0-2d2d-4c6a-9c3a-4e7a1a4f5b21", name: "Budi Santoso" },
  vehicle: {
    id: "9a4c9e2e-6a76-4f0c-9c9e-2f5b8d1a7c33",
    plateNumber: "B 1111 AA",
    make: "Toyota",
    model: "Avanza",
  },
  odometer: 12345,
  total: "166500.00",
  status: "final",
  paymentStatus: "paid",
};

describe("gluestack primitives in app compositions", () => {
  it("renders the spinner as an accessible loading indicator", async () => {
    await render(<Spinner />);

    expect(screen.getByLabelText("loading")).toBeOnTheScreen();
  });

  it("renders card and badge content as observable text", async () => {
    await render(
      <Card>
        <Text>Ringkasan transaksi</Text>
        <Badge variant="destructive">
          <BadgeText>Void</BadgeText>
        </Badge>
      </Card>,
    );

    expect(screen.getByText("Ringkasan transaksi")).toBeOnTheScreen();
    expect(screen.getByText("Void")).toBeOnTheScreen();
  });

  it("renders the success toast title", async () => {
    await render(
      <Toast action="success">
        <ToastTitle>Pembayaran tercatat</ToastTitle>
      </Toast>,
    );

    expect(screen.getByText("Pembayaran tercatat")).toBeOnTheScreen();
  });

  it("presses a transaction row through the gluestack Pressable", async () => {
    const onPress = jest.fn();
    await render(<TransactionRow transaction={transaction} onPress={onPress} />);

    await fireEvent.press(screen.getByLabelText("Transaksi INV/202612/0001"));

    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
