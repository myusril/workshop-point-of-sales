import { formatIdr } from "@workshop-pos/core";
import type { PaymentMethod } from "@workshop-pos/contracts";
import { useRouter } from "expo-router";
import { Check } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";

import { hasAction } from "@/src/auth/session-store";
import { useAuth } from "@/src/providers/AuthProvider";
import { useSale } from "@/src/providers/SaleProvider";
import { useSync } from "@/src/providers/SyncProvider";
import { NumericKeypad } from "@/src/components/NumericKeypad";
import { Field, Notice } from "@/src/components/forms";
import { Button, TextLink } from "@/src/components/ui";
import { generateClientKey, planPayments, type TenderInput } from "@/src/domain/sale";
import { useTheme } from "@/src/theme/ThemeProvider";
import {
  ActionBar,
  EmptyState,
  ErrorState,
  FrameHeader,
  Money,
  Plate,
  Screen,
  SectionHeader,
} from "@/src/ui";

/**
 * Payment (Meja v6): job strip, dark amount hero, 3-up method control, keypad,
 * and a fixed action bar. Money math, split tenders, the local commit, and the
 * idempotency key are unchanged; this file only recomposes the surface.
 */

interface TenderView {
  tender: TenderInput;
  applied: bigint;
  change: bigint;
}

function tenderViewsFor(
  tenders: readonly TenderInput[],
  remaining: bigint,
): TenderView[] {
  const [first, ...rest] = tenders;
  if (!first) return [];
  const applied = first.tendered < remaining ? first.tendered : remaining;
  const change = first.method === "CASH" ? first.tendered - applied : 0n;
  return [{ tender: first, applied, change }, ...tenderViewsFor(rest, remaining - applied)];
}

const METHODS: { value: PaymentMethod; label: string; hint: string }[] = [
  { value: "CASH", label: "Tunai", hint: "Uang diterima di konter" },
  { value: "TRANSFER", label: "Transfer", hint: "Catat referensi bank" },
  { value: "QRIS", label: "QRIS", hint: "Catat referensi QRIS" },
];

export default function BayarScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { cart, pricing, checkout, customer, vehicle, outletName } = useSale();
  const { online } = useSync();
  const { session } = useAuth();
  const canSell = hasAction(session, "create_sale");
  useEffect(() => {
    if (session && !canSell) router.replace("/");
  }, [canSell, router, session]);
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [digits, setDigits] = useState("");
  const [reference, setReference] = useState("");
  const [tenders, setTenders] = useState<TenderInput[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [limitMessage, setLimitMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const payingRef = useRef(false);
  const clientKeyRef = useRef(generateClientKey());

  const total = pricing?.total ?? 0n;
  const paidSoFar = useMemo(() => {
    let remaining = total;
    for (const tender of tenders) {
      if (remaining <= 0n) break;
      const take = tender.tendered < remaining ? tender.tendered : remaining;
      remaining -= take;
    }
    return total - remaining;
  }, [tenders, total]);
  const remaining = total - paidSoFar;
  const typed = BigInt(digits.length > 0 ? digits : "0");
  const tenderViews = useMemo(() => tenderViewsFor(tenders, total), [tenders, total]);
  const changePreview =
    method === "CASH" && typed > remaining && remaining >= 0n ? typed - remaining : 0n;

  const canSettle = remaining === 0n;
  const needsVehicle = cart.lines.some((line) => line.lineType === "SERVICE") && !vehicle;
  const canPay = canSettle && !needsVehicle;

  function addTender() {
    setError(null);
    if (typed <= 0n) {
      setError("Masukkan jumlah pembayaran.");
      return;
    }
    if (remaining <= 0n) {
      setError("Tagihan sudah lunas.");
      return;
    }
    const trimmedReference = reference.trim();
    if (method !== "CASH" && trimmedReference.length === 0) {
      setError("Referensi wajib diisi untuk pembayaran non-tunai.");
      return;
    }
    if (method !== "CASH" && typed > remaining) {
      setError("Pembayaran non-tunai tidak boleh melebihi sisa tagihan.");
      return;
    }
    const next: TenderInput = {
      method,
      tendered: typed,
      referenceNote: trimmedReference,
    };
    setTenders([...tenders, next]);
    setDigits("");
    setReference("");
  }

  async function pay() {
    if (payingRef.current) return;
    setError(null);
    let plan;
    try {
      plan = planPayments(total, tenders);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Pembayaran belum lengkap.");
      return;
    }
    payingRef.current = true;
    setSaving(true);
    try {
      const result = await checkout(plan.payments, { clientKey: clientKeyRef.current });
      router.replace({
        pathname: "/jual/struk/[clientKey]",
        params: { clientKey: result.clientKey, baru: "1" },
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Pembayaran gagal disimpan.");
    } finally {
      payingRef.current = false;
      setSaving(false);
    }
  }

  function removeTender(index: number) {
    setTenders((current) => current.filter((_entry, position) => position !== index));
    setError(null);
  }

  function goBack() {
    if (tenders.length === 0) {
      router.back();
      return;
    }
    Alert.alert(
      "Batalkan pembayaran?",
      "Pembayaran yang sudah ditambahkan belum tersimpan dan akan hilang.",
      [
        { text: "Tetap di sini", style: "cancel" },
        { text: "Batalkan", style: "destructive", onPress: () => router.back() },
      ],
    );
  }

  if (cart.lines.length === 0) {
    return (
      <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: theme.color.surface.canvas }}>
        <FrameHeader title="Pembayaran" onBack={() => router.back()} />
        <Screen edges={["bottom"]}>
          <EmptyState
            title="Tidak ada tagihan"
            body="Tambahkan spare part atau jasa di keranjang sebelum membayar."
            action={<Button label="Kembali ke Jual" onPress={() => router.back()} />}
          />
        </Screen>
      </SafeAreaView>
    );
  }

  const selectedMethod =
    METHODS.find((entry) => entry.value === method) ?? {
      value: "CASH" as const,
      label: "Tunai",
      hint: "Uang diterima di konter",
    };

  if (!pricing) {
    return (
      <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: theme.color.surface.canvas }}>
        <FrameHeader title="Pembayaran" onBack={() => router.back()} />
        <Screen edges={["bottom"]}>
          <ErrorState
            title="Harga tidak dapat dihitung"
            body="Keranjang tersimpan, tetapi harga belum dapat dihitung. Periksa kembali barang dan pajak outlet."
            action={<Button label="Kembali ke keranjang" onPress={() => router.back()} />}
          />
        </Screen>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: theme.color.surface.canvas }}>
      <FrameHeader
        title="Pembayaran"
        subtitle={outletName}
        onBack={goBack}
        backLabel="Keranjang"
      />
      <View
        style={{
          backgroundColor: theme.color.surface.sheet,
          borderBottomWidth: 1,
          borderBottomColor: theme.color.border.subtle,
          paddingHorizontal: theme.spacing[16],
          paddingVertical: theme.spacing[8],
          flexDirection: "row",
          alignItems: "center",
          gap: theme.spacing[12],
          minHeight: 48,
        }}
      >
        {vehicle ? <Plate value={vehicle.plate} /> : (
          <Text style={[theme.type("body.strong"), { color: theme.color.text.primary }]}>
            Tanpa kendaraan
          </Text>
        )}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            numberOfLines={1}
            style={[theme.type("caption.sm"), { color: theme.color.text.muted }]}
          >
            {customer?.name ?? "Pelanggan umum"}
            {vehicle ? ` · ${vehicle.brand} ${vehicle.model}` : ""}
          </Text>
        </View>
      </View>

      <View
        accessibilityLiveRegion="polite"
        style={{
          backgroundColor: theme.color.surface.frame,
          paddingHorizontal: theme.spacing[16],
          paddingVertical: theme.spacing[16],
          gap: theme.spacing[8],
        }}
      >
        <Text style={[theme.type("caption.sm"), { color: theme.color.text.mutedOnFrame }]}>
          Sisa tagihan
        </Text>
        <Money value={remaining} hero color={theme.color.text.onFrame} testID="balance-due" />
        <View style={{ gap: theme.spacing[2] }}>
          <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: theme.spacing[8] }}>
            <Text style={[theme.type("caption.sm"), { color: theme.color.text.mutedOnFrame }]}>
              {method === "CASH" ? "Uang diterima" : "Jumlah"}
            </Text>
            <Money
              value={typed}
              size="title.page"
              color={theme.color.text.onFrame}
              testID="received-amount"
            />
          </View>
          <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: theme.spacing[8] }}>
            <Text style={[theme.type("caption.sm"), { color: theme.color.text.mutedOnFrame }]}>
              Kembalian
            </Text>
            <Money value={changePreview} size="title.page" color={theme.color.text.onFrame} />
          </View>
        </View>
      </View>

      <Screen scroll padded edges={[]} style={{ paddingBottom: theme.spacing[24] }}>
        {tenderViews.map(({ tender, applied, change }, index) => (
          <View
            key={`${tender.method}-${index}`}
            style={{
              paddingVertical: theme.spacing[8],
              borderBottomWidth: 1,
              borderBottomColor: theme.color.border.subtle,
              gap: theme.spacing[4],
            }}
          >
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={[theme.type("body.strong"), { color: theme.color.text.primary }]}>
                {METHODS.find((entry) => entry.value === tender.method)?.label ?? tender.method}
              </Text>
              <Money value={applied} size="body.strong" />
            </View>
            {change > 0n ? (
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text style={[theme.type("caption.sm"), { color: theme.color.text.muted }]}>
                  Uang diterima {formatIdr(tender.tendered)}
                </Text>
                <Text style={[theme.type("caption.sm"), { color: theme.color.text.muted }]}>
                  Kembalian {formatIdr(change)}
                </Text>
              </View>
            ) : null}
            {tender.referenceNote ? (
              <Text style={[theme.type("caption.sm"), { color: theme.color.text.muted }]}>
                Ref: {tender.referenceNote}
              </Text>
            ) : null}
            {tender.method !== "CASH" ? (
              <Text style={[theme.type("caption.sm"), { color: theme.color.status.warning.fg }]}>
                Belum terverifikasi
              </Text>
            ) : null}
            <TextLink label="Hapus pembayaran" tone="danger" onPress={() => removeTender(index)} />
          </View>
        ))}

        {!canSettle ? (
          <>
            <SectionHeader
              right={
                <Text style={[theme.type("caption.sm"), { color: theme.color.text.muted }]}>
                  {selectedMethod.hint}
                </Text>
              }
            >
              Metode pembayaran
            </SectionHeader>
            <View accessibilityRole="radiogroup" style={{ flexDirection: "row", gap: theme.spacing[8] }}>
              {METHODS.map((entry) => {
                const selected = entry.value === method;
                return (
                  <Pressable
                    key={entry.value}
                    accessibilityRole="radio"
                    accessibilityLabel={entry.label}
                    accessibilityState={{ checked: selected }}
                    onPress={() => setMethod(entry.value)}
                    style={{
                      flex: 1,
                      minHeight: theme.size.primaryMobile,
                      borderRadius: theme.radius.sm,
                      borderWidth: selected ? 2 : 1,
                      borderColor: selected
                        ? theme.color.accent.teal
                        : theme.color.border.strong,
                      backgroundColor: selected
                        ? theme.color.accent.subtle
                        : theme.color.surface.sheet,
                      alignItems: "center",
                      justifyContent: "center",
                      paddingHorizontal: theme.spacing[4],
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing[4] }}>
                      {selected ? (
                        <Check size={theme.size.iconSm} color={theme.color.accent.text} />
                      ) : null}
                      <Text
                        numberOfLines={1}
                        style={[
                          theme.type("body.strong"),
                          { color: selected ? theme.color.accent.text : theme.color.text.secondary },
                        ]}
                      >
                        {entry.label}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>

            {method !== "CASH" ? (
              <Field
                label="Referensi pembayaran"
                value={reference}
                onChangeText={setReference}
                placeholder={
                  method === "TRANSFER" ? "Nama bank dan 4 digit terakhir" : "Nomor referensi QRIS"
                }
                maxLength={64}
              />
            ) : null}

            <View style={{ flexDirection: "row", gap: theme.spacing[8], flexWrap: "wrap" }}>
              <QuickAmount label="Uang pas" value={remaining} onPress={(value) => setDigits(value.toString())} />
              <QuickAmount label="Rp 50.000" value={50_000n} onPress={(value) => setDigits(value.toString())} />
              <QuickAmount label="Rp 100.000" value={100_000n} onPress={(value) => setDigits(value.toString())} />
            </View>

            <NumericKeypad
              value={digits}
              onChange={setDigits}
              onLimit={() => setLimitMessage("Maksimal 12 digit.")}
            />
            {limitMessage ? (
              <Text
                accessibilityLiveRegion="polite"
                style={[theme.type("caption.sm"), { color: theme.color.status.warning.fg }]}
              >
                {limitMessage}
              </Text>
            ) : null}

            <Button label="Tambahkan pembayaran" variant="secondary" onPress={addTender} />
          </>
        ) : (
          <Notice
            tone="success"
            title="Tagihan sudah tertutup"
            message={`Total ${formatIdr(total)}. Tekan Bayar untuk menyimpan transaksi di perangkat.`}
          />
        )}

        {error ? <Notice tone="danger" message={error} /> : null}
        {needsVehicle ? (
          <Notice
            tone="danger"
            title="Kendaraan belum dipilih"
            message="Baris jasa memerlukan kendaraan. Pilih kendaraan pelanggan sebelum membayar."
            action={
              <Button
                label="Pilih kendaraan"
                variant="secondary"
                onPress={() => router.push("/pilih-kendaraan")}
              />
            }
          />
        ) : null}
        {!online ? (
          <Notice
            tone="warning"
            message="Anda offline. Pembayaran disimpan di perangkat dan struk lokal dapat dicetak sekarang."
          />
        ) : null}
      </Screen>

      <ActionBar
        note={
          !canSettle
            ? "Tambahkan pembayaran sampai sisa tagihan Rp 0."
            : needsVehicle
              ? "Pilih kendaraan dulu untuk transaksi jasa."
              : null
        }
      >
        <View style={{ flexDirection: "row", gap: theme.spacing[8] }}>
          <Button label="Batal" variant="secondary" onPress={goBack} style={{ flex: 1 }} />
          <View style={{ flex: 2 }}>
            <Button
              label={saving ? "Menyimpan…" : `Bayar ${formatIdr(total)}`}
              onPress={() => void pay()}
              disabled={!canPay || saving || !canSell}
              loading={saving}
            />
          </View>
        </View>
      </ActionBar>
    </SafeAreaView>
  );
}

function QuickAmount({
  label,
  value,
  onPress,
}: {
  label: string;
  value: bigint;
  onPress: (value: bigint) => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => onPress(value)}
      style={{
        minHeight: theme.size.targetMobile,
        paddingHorizontal: theme.spacing[12],
        borderRadius: theme.radius.sm,
        borderWidth: 1,
        borderColor: theme.color.border.strong,
        backgroundColor: theme.color.surface.sheet,
        justifyContent: "center",
      }}
    >
      <Text style={[theme.type("body.strong"), { color: theme.color.text.primary }]}>{label}</Text>
    </Pressable>
  );
}
