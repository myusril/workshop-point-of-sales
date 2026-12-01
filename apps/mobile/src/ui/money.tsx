import { formatIdr, normalizePlate } from "@workshop-pos/core";
import { Text, View, useWindowDimensions } from "react-native";

import type { LifecycleTone, TypeStep } from "@/src/theme/theme";
import { useTheme } from "@/src/theme/ThemeProvider";

/**
 * Money, plate, and status primitives. Money uses tabular Inter and never
 * abbreviates; an unknown amount is an em dash, never Rp 0.
 */

export function Money({
  value,
  size = "numeric.lg",
  color,
  testID,
  hero = false,
  fit = false,
}: {
  value: bigint | null;
  size?: TypeStep;
  color?: string;
  testID?: string;
  hero?: boolean;
  /** Shrink a single-line value to the available cell instead of clipping it. */
  fit?: boolean;
}) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const heroStep = Math.min(34, Math.max(28, Math.round(width * 0.085)));
  const text = value === null ? "—" : formatIdr(value);
  return (
    <Text
      testID={testID}
      accessibilityLabel={value === null ? "Nilai tidak tersedia" : text}
      numberOfLines={1}
      adjustsFontSizeToFit={fit}
      minimumFontScale={fit ? 0.7 : undefined}
      style={[
        hero ? theme.type("money.hero") : theme.type(size),
        {
          color: color ?? theme.color.text.primary,
          fontVariant: ["tabular-nums"],
          ...(hero ? { fontSize: heroStep, lineHeight: heroStep + 6 } : null),
        },
      ]}
    >
      {text}
    </Text>
  );
}

export function Plate({
  value,
  size = "mono",
  color,
}: {
  value: string;
  size?: TypeStep;
  color?: string;
}) {
  const theme = useTheme();
  const canonical = normalizePlate(value);
  return (
    <Text
      accessibilityLabel={`Nomor polisi ${canonical}`}
      numberOfLines={1}
      style={[
        theme.type(size),
        {
          color: color ?? theme.color.text.primary,
          letterSpacing: 0.04 * (theme.type(size).fontSize ?? 13),
          fontVariant: ["tabular-nums"],
        },
      ]}
    >
      {canonical}
    </Text>
  );
}

export function StatusPill({
  label,
  tone,
  compact = false,
}: {
  label: string;
  tone: LifecycleTone;
  compact?: boolean;
}) {
  const theme = useTheme();
  const colors = theme.lifecycle(tone);
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "stretch",
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: theme.radius.xs,
        backgroundColor: colors.bg,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          width: theme.border.width.rail,
          backgroundColor: colors.fg,
        }}
      />
      <Text
        style={[
          compact ? theme.type("caption.sm") : theme.type("label.sm"),
          {
            color: colors.fg,
            paddingHorizontal: theme.spacing[8],
            paddingVertical: compact ? theme.spacing[2] : theme.spacing[4],
          },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}
