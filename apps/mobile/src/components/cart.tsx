import { formatIdr } from "@workshop-pos/core";
import type { ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import type { CartLine } from "@/src/domain/sale";
import type { OutletSettings } from "@/src/db/repository";
import type { OrderPricing } from "@/src/pricing/order-pricing";
import { useTheme } from "@/src/theme/ThemeProvider";
import { Money, StatusPill } from "@/src/ui/money";

function StepperButton({
  label,
  symbol,
  onPress,
  disabled = false,
}: {
  label: string;
  symbol: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        width: theme.size.targetMobile,
        height: theme.size.targetMobile,
        borderRadius: theme.radius.sm,
        borderWidth: 1,
        borderColor: theme.color.border.strong,
        alignItems: "center",
        justifyContent: "center",
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Text style={[theme.type("title.md"), { color: theme.color.text.primary }]}>{symbol}</Text>
    </Pressable>
  );
}

export function CartLineRow({
  line,
  pricedTotal,
  onDecrease,
  onIncrease,
  onRemove,
}: {
  line: CartLine;
  pricedTotal: bigint;
  onDecrease: () => void;
  onIncrease: () => void;
  onRemove: () => void;
}) {
  const theme = useTheme();
  return (
    <View
      style={{
        paddingVertical: theme.spacing[8],
        borderBottomWidth: 1,
        borderBottomColor: theme.color.border.subtle,
        gap: theme.spacing[4],
      }}
    >
      <View style={{ flexDirection: "row", gap: theme.spacing[8], alignItems: "flex-start" }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            numberOfLines={2}
            style={[theme.type("ticket.name"), { color: theme.color.text.primary }]}
          >
            {line.description}
          </Text>
          <Text style={[theme.type("caption.sm"), { color: theme.color.text.muted }]}>
            {line.lineType === "PRODUCT" ? "Spare part" : "Jasa"} · {line.quantity} ×{" "}
            {formatIdr(line.unitPrice)}
          </Text>
        </View>
        <Money value={pricedTotal} size="ticket.amount" />
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing[8] }}>
        <StepperButton label="Kurangi jumlah" symbol="−" onPress={onDecrease} disabled={line.quantity <= 1} />
        <Text
          accessibilityLabel={`Jumlah ${line.quantity}`}
          style={[theme.type("ticket.qty"), { color: theme.color.text.primary, minWidth: 28, textAlign: "center" }]}
        >
          {line.quantity}
        </Text>
        <StepperButton label="Tambah jumlah" symbol="+" onPress={onIncrease} />
        <View style={{ flex: 1 }} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Hapus ${line.description}`}
          onPress={onRemove}
          style={{
            minHeight: theme.size.targetMobile,
            minWidth: theme.size.targetMobile,
            paddingHorizontal: theme.spacing[8],
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={[theme.type("label.sm"), { color: theme.color.status.danger.fg }]}>
            Hapus
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

export function CartTotals({
  productSubtotal,
  serviceSubtotal,
  pricing,
  settings,
  pricingError,
  discountBlocked,
  discountBlockReason,
  footer,
}: {
  productSubtotal: bigint;
  serviceSubtotal: bigint;
  pricing: OrderPricing | null;
  settings: OutletSettings | null;
  pricingError: string | null;
  discountBlocked?: boolean;
  discountBlockReason?: string | null;
  footer?: ReactNode;
}) {
  const theme = useTheme();
  const rows: { label: string; value: bigint }[] = [
    { label: "Subtotal spare part", value: productSubtotal },
    { label: "Subtotal jasa", value: serviceSubtotal },
  ];
  return (
    <View style={{ gap: theme.spacing[4] }}>
      {rows.map((row) => (
        <View key={row.label} style={{ flexDirection: "row", justifyContent: "space-between", gap: theme.spacing[8] }}>
          <Text style={[theme.type("body"), { color: theme.color.text.secondary }]}>{row.label}</Text>
          <Money value={row.value} size="body" />
        </View>
      ))}
      {pricing && pricing.discountTotal > 0n ? (
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text style={[theme.type("body"), { color: theme.color.text.secondary }]}>Diskon</Text>
          <Money value={-pricing.discountTotal} size="body" />
        </View>
      ) : null}
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={[theme.type("body"), { color: theme.color.text.secondary }]}>
          PPN {settings?.taxRate ?? 11}%
        </Text>
        <Money value={pricing?.taxTotal ?? null} size="body" />
      </View>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "baseline",
          gap: theme.spacing[8],
          paddingTop: theme.spacing[4],
          borderTopWidth: 1,
          borderTopColor: theme.color.border.subtle,
        }}
      >
        <Text style={[theme.type("body.strong"), { color: theme.color.text.primary }]}>Total</Text>
        <Money value={pricing?.total ?? null} size="counter.total" testID="cart-total" />
      </View>
      {pricingError ? (
        <Text
          accessibilityLiveRegion="assertive"
          style={[theme.type("caption.sm"), { color: theme.color.status.danger.fg }]}
        >
          {pricingError}
        </Text>
      ) : null}
      {discountBlocked ? (
        <Text style={[theme.type("caption.sm"), { color: theme.color.status.warning.fg }]}>
          {discountBlockReason ?? "Diskon memerlukan persetujuan Admin."}
        </Text>
      ) : null}
      {footer}
    </View>
  );
}

export function CartContext({
  customer,
  vehicle,
  onCustomers,
  onVehicles,
}: {
  customer: { name: string } | null;
  vehicle: { plate: string } | null;
  onCustomers: () => void;
  onVehicles: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: theme.spacing[8] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={customer ? `Pelanggan ${customer.name}. Ganti pelanggan` : "Pilih pelanggan"}
        onPress={onCustomers}
        style={{
          flex: 1,
          minHeight: theme.size.targetMobile,
          borderRadius: theme.radius.sm,
          borderWidth: 1,
          borderColor: theme.color.border.strong,
          backgroundColor: theme.color.surface.sheet,
          justifyContent: "center",
          paddingHorizontal: theme.spacing[12],
        }}
      >
        <Text style={[theme.type("caption.sm"), { color: theme.color.text.muted }]}>Pelanggan</Text>
        <Text numberOfLines={1} style={[theme.type("body.strong"), { color: theme.color.text.primary }]}>
          {customer?.name ?? "Pelanggan umum"}
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={vehicle ? `Kendaraan ${vehicle.plate}. Ganti kendaraan` : "Pilih kendaraan"}
        onPress={onVehicles}
        style={{
          flex: 1,
          minHeight: theme.size.targetMobile,
          borderRadius: theme.radius.sm,
          borderWidth: 1,
          borderColor: theme.color.border.strong,
          backgroundColor: theme.color.surface.sheet,
          justifyContent: "center",
          paddingHorizontal: theme.spacing[12],
        }}
      >
        <Text style={[theme.type("caption.sm"), { color: theme.color.text.muted }]}>Kendaraan</Text>
        <Text numberOfLines={1} style={[theme.type("body.strong"), { color: theme.color.text.primary }]}>
          {vehicle?.plate ?? "Tanpa kendaraan"}
        </Text>
      </Pressable>
    </View>
  );
}

export function CartPanel({
  children,
  context,
  totals,
  footer,
  count,
}: {
  children: ReactNode;
  context: ReactNode;
  totals: ReactNode;
  footer: ReactNode;
  count: number;
}) {
  const theme = useTheme();
  return (
    <View
      style={{
        width: theme.size.cartPane,
        borderLeftWidth: 1,
        borderLeftColor: theme.color.border.default,
        backgroundColor: theme.color.surface.sheet,
      }}
    >
      <View
        style={{
          paddingHorizontal: theme.spacing[16],
          paddingVertical: theme.spacing[12],
          borderBottomWidth: 1,
          borderBottomColor: theme.color.border.subtle,
          gap: theme.spacing[4],
        }}
      >
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={[theme.type("section"), { color: theme.color.text.primary }]}>Keranjang</Text>
          <StatusPill label={`${count} item`} tone="draft" compact />
        </View>
        {context}
      </View>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: theme.spacing[16], paddingVertical: theme.spacing[8] }}
      >
        {children}
      </ScrollView>
      <View
        style={{
          padding: theme.spacing[16],
          borderTopWidth: 1,
          borderTopColor: theme.color.border.subtle,
          gap: theme.spacing[12],
        }}
      >
        {totals}
        {footer}
      </View>
    </View>
  );
}
