import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { formatMoney, parseMoney } from "@workshop/domain";
import type { PaymentMethod } from "@workshop/contracts";
import { CircleAlert } from "lucide-react-native";
import { Alert, AlertIcon, AlertText } from "@/components/ui/alert";
import { Button, ButtonSpinner, ButtonText } from "@/components/ui/button";
import { HStack } from "@/components/ui/hstack";
import { Input, InputField } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { Toast, ToastTitle, useToast } from "@/components/ui/toast";
import { VStack } from "@/components/ui/vstack";
import { ErrorState, LoadingState, Screen } from "@/components/app/screen";
import { useAuth } from "@/features/auth/session";
import { useOutlet } from "@/features/outlet/outlet-context";
import { useTransaction } from "@/features/till/queries";
import { validatePayment } from "@/features/till/payments";
import { formatIdr } from "@/features/till/format";
import { ApiRequestError } from "@/lib/api-client";
import { randomUUID } from "expo-crypto";

const METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "cash", label: "Tunai" },
  { value: "transfer", label: "Transfer" },
  { value: "qris", label: "QRIS" },
  { value: "debit", label: "Debit" },
  { value: "credit", label: "Kredit" },
];

function paymentErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError)) return "Pembayaran gagal. Coba lagi.";
  switch (error.code) {
    case "PAYMENT_EXCEEDS_BALANCE":
      return "Melebihi sisa tagihan.";
    case "TRANSACTION_ALREADY_PAID":
      return "Transaksi sudah lunas.";
    case "TRANSACTION_VOIDED":
      return "Transaksi sudah dibatalkan.";
    case "PAYMENT_TENDERED_REQUIRED":
      return "Nominal tunai diterima wajib diisi.";
    case "PAYMENT_TENDERED_INSUFFICIENT":
      return "Nominal diterima kurang dari jumlah pembayaran.";
    case "PAYMENT_TENDERED_NOT_ALLOWED":
      return "Hanya pembayaran tunai memakai nominal diterima.";
    default:
      return error.kind === "network"
        ? "Tidak dapat terhubung ke server."
        : error.message || "Pembayaran gagal. Coba lagi.";
  }
}

export default function PaymentRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { outlet, retryCapability } = useOutlet();
  const { client, token } = useAuth();
  const queryClient = useQueryClient();
  const toast = useToast();
  const transaction = useTransaction(outlet?.id ?? null, id ?? null);
  const attempt = useRef<{ key: string; body: string } | null>(null);
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [amount, setAmount] = useState("");
  const [tendered, setTendered] = useState("");
  const [reference, setReference] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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
  let balance = 0n;
  try {
    balance = parseMoney(data.balance);
  } catch {
    balance = 0n;
  }
  const balanceInput = formatMoney(balance).replace(/\.00$/, "");
  const effectiveAmount = amount.length > 0 ? amount : balanceInput;
  const validation = validatePayment(
    { method, amount: effectiveAmount, tendered, reference },
    balance,
  );

  async function submit() {
    if (!outlet || !token || !validation.request || submitting) return;
    const body = JSON.stringify(validation.request);
    let key = attempt.current?.key;
    if (!attempt.current || attempt.current.body !== body) {
      key = randomUUID();
      attempt.current = { key, body };
    }
    if (!key) return;

    setSubmitting(true);
    setErrorMessage(null);
    try {
      await client.createPayment(outlet.id, data.id, validation.request, key, token);
      await queryClient.invalidateQueries({
        queryKey: ["transaction", outlet.id, data.id],
      });
      await queryClient.invalidateQueries({ queryKey: ["transactions", outlet.id] });
      toast.show({
        placement: "top",
        duration: 3000,
        render: ({ id: toastId }) => (
          <Toast nativeID={`toast-${toastId}`} action="success">
            <ToastTitle>Pembayaran tercatat</ToastTitle>
          </Toast>
        ),
      });
      router.back();
    } catch (error) {
      if (error instanceof ApiRequestError && error.kind === "conflict") {
        void transaction.refetch();
      }
      if (error instanceof ApiRequestError && error.kind === "validation") {
        void transaction.refetch();
      }
      if (error instanceof ApiRequestError && error.kind === "forbidden") {
        retryCapability();
      }
      setErrorMessage(paymentErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Screen>
      <VStack space="xs">
        <Text className="text-2xl font-bold text-foreground">Pembayaran</Text>
        <Text className="text-sm text-muted-foreground">
          {data.invoiceNumber} · Sisa {formatIdr(balance)}
        </Text>
      </VStack>

      <VStack space="sm">
        <Text className="text-sm font-medium text-muted-foreground">Metode</Text>
        <HStack space="xs" className="flex-wrap gap-2">
          {METHODS.map((item) => (
            <Button
              key={item.value}
              size="sm"
              variant={method === item.value ? "default" : "outline"}
              className="h-10"
              onPress={() => {
                setMethod(item.value);
                setErrorMessage(null);
              }}
              accessibilityState={{ selected: method === item.value }}
            >
              <ButtonText>{item.label}</ButtonText>
            </Button>
          ))}
        </HStack>
      </VStack>

      <VStack space="xs">
        <Text className="text-sm font-medium text-muted-foreground">Jumlah</Text>
        <Input>
          <InputField
            accessibilityLabel="Jumlah pembayaran"
            keyboardType="decimal-pad"
            value={effectiveAmount}
            onChangeText={setAmount}
            placeholder="0"
          />
        </Input>
        {validation.errors.amount ? (
          <Text className="text-sm text-destructive">{validation.errors.amount}</Text>
        ) : null}
      </VStack>

      {method === "cash" ? (
        <VStack space="xs">
          <Text className="text-sm font-medium text-muted-foreground">Tunai diterima</Text>
          <Input>
            <InputField
              accessibilityLabel="Tunai diterima"
              keyboardType="decimal-pad"
              value={tendered}
              onChangeText={setTendered}
              placeholder="0"
            />
          </Input>
          {validation.errors.tendered ? (
            <Text className="text-sm text-destructive">{validation.errors.tendered}</Text>
          ) : null}
          {validation.change !== null && validation.change >= 0n ? (
            <Text className="text-sm text-muted-foreground">
              Kembali {formatIdr(validation.change)}
            </Text>
          ) : null}
        </VStack>
      ) : (
        <VStack space="xs">
          <Text className="text-sm font-medium text-muted-foreground">Referensi (opsional)</Text>
          <Input>
            <InputField
              accessibilityLabel="Referensi pembayaran"
              value={reference}
              onChangeText={setReference}
              placeholder="Nomor referensi"
            />
          </Input>
          {validation.errors.reference ? (
            <Text className="text-sm text-destructive">{validation.errors.reference}</Text>
          ) : null}
        </VStack>
      )}

      {errorMessage ? (
        <Alert variant="destructive" accessibilityRole="alert">
          <AlertIcon as={CircleAlert} />
          <AlertText>{errorMessage}</AlertText>
        </Alert>
      ) : null}

      <Button
        className="h-12"
        disabled={submitting || !validation.request || balance <= 0n}
        onPress={() => void submit()}
        accessibilityLabel="Simpan pembayaran"
      >
        {submitting ? <ButtonSpinner /> : <ButtonText>Simpan Pembayaran</ButtonText>}
      </Button>
    </Screen>
  );
}
