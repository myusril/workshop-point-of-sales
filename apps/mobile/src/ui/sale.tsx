import { formatIdr } from "@workshop-pos/core";
import { Plus } from "lucide-react-native";
import { Pressable, Text, View } from "react-native";

import { useTheme } from "@/src/theme/ThemeProvider";
import { elevationStyle } from "./elevation";
import { Money } from "./money";

export interface ProductTileModel {
  id: string;
  name: string;
  code: string | null;
  meta: string;
  price: bigint;
  disabled?: boolean;
  disabledReason?: string;
}

/**
 * Product/service tile. The whole card is the tap target; the plus is a visual
 * affordance, not a nested button. Long names clamp to two lines and the price
 * never wraps.
 */
export function ProductTile({
  item,
  onAdd,
  highlighted = false,
}: {
  item: ProductTileModel;
  onAdd: (item: ProductTileModel) => void;
  highlighted?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Tambah ${item.name}, ${formatIdr(item.price)}${
        item.disabled ? `, ${item.disabledReason ?? "tidak tersedia"}` : ""
      }`}
      accessibilityState={{ disabled: Boolean(item.disabled) }}
      disabled={item.disabled}
      onPress={() => onAdd(item)}
      style={({ pressed }) => [
        {
          flex: 1,
          minWidth: 0,
          minHeight: theme.size.productTile,
          padding: theme.spacing[12],
          gap: theme.spacing[4],
          borderRadius: theme.radius.md,
          borderWidth: 1,
          borderColor: highlighted ? theme.color.accent.teal : theme.color.border.default,
          backgroundColor: pressed ? theme.color.bg.hover : theme.color.surface.sheet,
          opacity: item.disabled ? 0.6 : 1,
          justifyContent: "space-between",
        },
        elevationStyle(theme, "1"),
      ]}
    >
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          gap: theme.spacing[4],
          paddingRight: 44,
        }}
      >
        <Text
          numberOfLines={1}
          style={[theme.type("caption.sm"), { color: theme.color.text.muted, flexShrink: 1 }]}
        >
          {item.code ?? "—"}
        </Text>
        <Text
          numberOfLines={1}
          style={[
            theme.type("caption.sm"),
            {
              color: item.disabled ? theme.color.status.danger.fg : theme.color.text.muted,
              fontVariant: ["tabular-nums"],
            },
          ]}
        >
          {item.meta}
        </Text>
      </View>
      <Text
        numberOfLines={2}
        style={[theme.type("product.name"), { color: theme.color.text.primary, paddingRight: 40 }]}
      >
        {item.name}
      </Text>
      <Money
        value={item.price}
        size={formatIdr(item.price).length > 17 ? "caption" : "product.price"}
      />
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          position: "absolute",
          top: theme.spacing[12],
          right: theme.spacing[12],
          width: 36,
          height: 36,
          borderRadius: theme.radius.sm,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: item.disabled ? theme.color.bg.disabled : theme.color.accent.subtle,
        }}
      >
        <Plus
          size={theme.size.iconMd}
          color={item.disabled ? theme.color.text.muted : theme.color.accent.teal}
        />
      </View>
      {item.disabled && item.disabledReason ? (
        <Text style={[theme.type("caption.sm"), { color: theme.color.status.danger.fg }]}>
          {item.disabledReason}
        </Text>
      ) : null}
    </Pressable>
  );
}

export function CartBar({
  itemCount,
  total,
  onPress,
  disabled = false,
}: {
  itemCount: number;
  total: bigint | null;
  onPress: () => void;
  disabled?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Keranjang, ${itemCount} item, total ${
        total === null ? "tidak tersedia" : formatIdr(total)
      }. Buka rincian.`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: theme.size.cartBar,
        paddingHorizontal: theme.spacing[16],
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing[12],
        backgroundColor: pressed ? theme.color.bg.hover : theme.color.surface.sheet,
        borderTopWidth: 1,
        borderTopColor: theme.color.border.subtle,
      })}
    >
      <View
        style={{
          minWidth: 32,
          height: 32,
          paddingHorizontal: theme.spacing[8],
          borderRadius: theme.radius.sm,
          backgroundColor: theme.color.accent.subtle,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text
          style={[theme.type("body.strong"), { color: theme.color.accent.text }]}
        >
          {itemCount}
        </Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[theme.type("caption.sm"), { color: theme.color.text.muted }]}>
          Jual · Keranjang · {itemCount} item
        </Text>
        <Money value={total} size="counter.total" />
      </View>
      <Text style={[theme.type("body.strong"), { color: theme.color.accent.text }]}>
        Lihat
      </Text>
    </Pressable>
  );
}
