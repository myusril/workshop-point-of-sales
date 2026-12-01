import { Check, ChevronRight } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

import { useTheme } from "@/src/theme/ThemeProvider";

/**
 * Meja v6 record rows. Lists share one tap target: a 48 dp row with a hairline
 * rule, a strong title, one muted line, and a trailing affordance. Selection is
 * a rail plus a check, never colour alone.
 */
export function RecordRow({
  title,
  subtitle,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  selected = false,
  disabled = false,
  busy = false,
  showChevron = false,
  right,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  onPress: () => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
  selected?: boolean;
  disabled?: boolean;
  busy?: boolean;
  showChevron?: boolean;
  right?: ReactNode;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{
        selected: selected || undefined,
        disabled,
        ...(busy ? { busy: true } : null),
      }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: theme.size.rowMobile,
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing[12],
        paddingVertical: theme.spacing[12],
        paddingHorizontal: theme.spacing[12],
        borderBottomWidth: 1,
        borderBottomColor: theme.color.border.subtle,
        borderLeftWidth: theme.border.width.rail,
        borderLeftColor: selected ? theme.color.accent.teal : "transparent",
        backgroundColor: pressed
          ? theme.color.bg.hover
          : selected
            ? theme.color.accent.subtle
            : "transparent",
        opacity: disabled ? 0.55 : 1,
      })}
    >
      <View style={{ flex: 1, minWidth: 0, gap: theme.spacing[2] }}>
        {typeof title === "string" ? (
          <Text
            numberOfLines={1}
            style={[theme.type("body.strong"), { color: theme.color.text.primary }]}
          >
            {title}
          </Text>
        ) : (
          title
        )}
        {typeof subtitle === "string" ? (
          <Text
            numberOfLines={1}
            style={[theme.type("caption.sm"), { color: theme.color.text.muted }]}
          >
            {subtitle}
          </Text>
        ) : (
          subtitle
        )}
      </View>
      {right}
      {selected ? (
        <Check size={theme.size.iconMd} color={theme.color.accent.teal} />
      ) : showChevron ? (
        <ChevronRight size={theme.size.iconMd} color={theme.color.text.muted} />
      ) : null}
    </Pressable>
  );
}

/** Label/value line for detail cards; the value keeps its own formatting. */
export function DetailRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "baseline",
        justifyContent: "space-between",
        gap: theme.spacing[8],
      }}
    >
      <Text style={[theme.type("body"), { color: theme.color.text.secondary }]}>{label}</Text>
      <View style={{ flexShrink: 1, alignItems: "flex-end" }}>{children}</View>
    </View>
  );
}
