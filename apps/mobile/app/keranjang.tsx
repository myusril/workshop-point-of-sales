import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useEffect, useRef, useState } from "react";
import { Alert, Text, TextInput, View } from "react-native";

import { hasAction } from "@/src/auth/session-store";
import { CartContext, CartLineRow, CartTotals } from "@/src/components/cart";
import { Notice } from "@/src/components/forms";
import { Button, TextLink } from "@/src/components/ui";
import { useAuth } from "@/src/providers/AuthProvider";
import { useSale } from "@/src/providers/SaleProvider";
import { isDiscountAboveCap } from "@/src/pricing/order-pricing";
import { useTheme } from "@/src/theme/ThemeProvider";
import { ActionBar, EmptyState, FrameHeader, Screen, SectionHeader } from "@/src/ui";

/**
 * Full ticket (Meja v6): the detailed cart for discount and line editing. The
 * phone entry point is the cart sheet's "Lihat rincian"; payment remains the
 * single primary action and all money math is the existing domain path.
 */
export default function KeranjangScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { session } = useAuth();
  const {
    cart,
    pricing,
    pricingError,
    settings,
    customer,
    vehicle,
    productSubtotal,
    serviceSubtotal,
    discountBlocked,
    discountBlockReason,
    setQuantity,
    removeLine,
    restoreLine,
    setOrderDiscountPercent,
    clearCart,
  } = useSale();
  const [discountText, setDiscountText] = useState(
    cart.discountPercent === null ? "" : String(cart.discountPercent),
  );
  const [discountCapError, setDiscountCapError] = useState<string | null>(null);
  const [undoLine, setUndoLine] = useState<{
    line: (typeof cart.lines)[number];
    index: number;
  } | null>(null);
  const [announcement, setAnnouncement] = useState<string | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      clearTimeout(undoTimer.current ?? undefined);
    };
  }, []);

  function handleRemove(lineKey: string, description: string) {
    const index = cart.lines.findIndex((entry) => entry.lineKey === lineKey);
    const line = cart.lines[index];
    removeLine(lineKey);
    if (!line) return;
    setUndoLine({ line, index });
    clearTimeout(undoTimer.current ?? undefined);
    undoTimer.current = setTimeout(() => setUndoLine(null), 5_000);
    setAnnouncement(`${description} dihapus dari keranjang.`);
  }

  function handleUndo() {
    if (!undoLine) return;
    restoreLine(undoLine.line, undoLine.index);
    setAnnouncement(`${undoLine.line.description} dikembalikan ke keranjang.`);
    setUndoLine(null);
  }

  function changeDiscount(text: string) {
    const digitsOnly = text.replace(/[^0-9]/g, "").slice(0, 3);
    setDiscountText(digitsOnly);
    if (digitsOnly.length === 0) {
      setOrderDiscountPercent(null);
      setDiscountCapError(null);
      return;
    }
    const percent = Number.parseInt(digitsOnly, 10);
    const base = pricing?.subtotal ?? 0n;
    const proposed = (base * BigInt(percent)) / 100n;
    if (
      isDiscountAboveCap(base, proposed, settings?.cashierDiscountCapPercent ?? 0) &&
      !hasAction(session, "override_discount")
    ) {
      setDiscountText("");
      setOrderDiscountPercent(null);
      setDiscountCapError(
        `Diskon di atas ${settings?.cashierDiscountCapPercent ?? 0}% memerlukan persetujuan Admin atau Pemilik.`,
      );
      return;
    }
    setDiscountCapError(null);
    setOrderDiscountPercent(percent);
  }

  function confirmClear() {
    Alert.alert(
      "Kosongkan keranjang?",
      `${cart.lines.length} baris akan dihapus dari keranjang ini.`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Kosongkan",
          style: "destructive",
          onPress: () => {
            clearCart();
            router.back();
          },
        },
      ],
    );
  }

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: theme.color.surface.canvas }}>
      <FrameHeader
        title="Keranjang"
        subtitle={`${cart.lines.length} baris`}
        onBack={() => router.back()}
      />
      <Screen scroll padded edges={[]} style={{ paddingBottom: theme.spacing[24] }}>
        {cart.lines.length === 0 ? (
          <EmptyState
            title="Keranjang masih kosong"
            body="Tambah spare part atau jasa dari katalog sebelum membuka rincian."
            action={<Button label="Kembali ke Jual" onPress={() => router.back()} />}
          />
        ) : (
          <>
            <CartContext
              customer={customer}
              vehicle={vehicle}
              onCustomers={() => router.push("/pilih-pelanggan")}
              onVehicles={() => router.push("/pilih-kendaraan")}
            />
            <SectionHeader
              right={
                <TextLink label="Kosongkan" onPress={confirmClear} tone="danger" />
              }
            >
              Baris transaksi
            </SectionHeader>
            {[...cart.lines].reverse().map((line) => {
              const pricedIndex = cart.lines.findIndex((entry) => entry.lineKey === line.lineKey);
              return (
                <CartLineRow
                  key={line.lineKey}
                  line={line}
                  pricedTotal={
                    pricing?.lines[pricedIndex]?.lineTotal ??
                    line.unitPrice * BigInt(line.quantity)
                  }
                  onDecrease={() => setQuantity(line.lineKey, line.quantity - 1)}
                  onIncrease={() => setQuantity(line.lineKey, line.quantity + 1)}
                  onRemove={() => handleRemove(line.lineKey, line.description)}
                />
              );
            })}
            <CartTotals
              productSubtotal={productSubtotal}
              serviceSubtotal={serviceSubtotal}
              pricing={pricing}
              settings={settings}
              pricingError={pricingError}
              discountBlocked={discountBlocked}
              discountBlockReason={discountBlockReason}
              footer={
                <View style={{ gap: theme.spacing[4] }}>
                  <Text style={[theme.type("label.sm"), { color: theme.color.text.secondary }]}>
                    Diskon pesanan (%)
                  </Text>
                  <TextInput
                    accessibilityLabel="Diskon pesanan dalam persen"
                    value={discountText}
                    onChangeText={changeDiscount}
                    keyboardType="number-pad"
                    placeholder="0"
                    placeholderTextColor={theme.color.text.muted}
                    style={[
                      theme.type("body"),
                      {
                        minWidth: 84,
                        minHeight: theme.size.targetMobile,
                        borderWidth: 1,
                        borderColor: theme.color.border.strong,
                        borderRadius: theme.radius.sm,
                        paddingHorizontal: theme.spacing[8],
                        color: theme.color.text.primary,
                        backgroundColor: theme.color.surface.sheet,
                      },
                    ]}
                  />
                  {cart.discountPercent ? (
                    <TextLink
                      label="Hapus diskon"
                      onPress={() => {
                        setDiscountText("");
                        setOrderDiscountPercent(null);
                      }}
                    />
                  ) : null}
                </View>
              }
            />
            {undoLine ? (
              <Notice
                tone="neutral"
                message={`${undoLine.line.description} dihapus.`}
                action={<TextLink label="Urungkan" onPress={handleUndo} />}
              />
            ) : null}
            {announcement ? (
              <Text accessibilityLiveRegion="polite" style={[theme.type("caption.sm"), { color: theme.color.text.secondary }]}>
                {announcement}
              </Text>
            ) : null}
            {discountCapError ? <Notice tone="warning" message={discountCapError} /> : null}
          </>
        )}
      </Screen>
      {cart.lines.length > 0 ? (
        <ActionBar note={pricingError}>
          <Button
            label="Lanjut bayar"
            onPress={() => router.push("/jual/bayar")}
            disabled={!pricing || Boolean(pricingError)}
          />
        </ActionBar>
      ) : null}
    </SafeAreaView>
  );
}
