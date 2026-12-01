import { ChevronRight, type LucideIcon } from "lucide-react-native";
import { Pressable, Text, View } from "react-native";

import type { LifecycleTone } from "@/src/theme/theme";
import { useTheme } from "@/src/theme/ThemeProvider";
import { StatusPill } from "./money";

export function ActionRow({
  title,
  body,
  statusLabel,
  tone,
  onPress,
}: {
  title: string;
  body: string;
  statusLabel: string;
  tone: LifecycleTone;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${statusLabel}. ${body}`}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing[12],
        minHeight: theme.size.rowMobile,
        paddingVertical: theme.spacing[12],
        paddingHorizontal: theme.spacing[12],
        borderRadius: theme.radius.md,
        borderWidth: 1,
        borderColor: theme.color.border.default,
        backgroundColor: pressed ? theme.color.bg.hover : theme.color.surface.sheet,
      })}
    >
      <View style={{ flex: 1, minWidth: 0, gap: theme.spacing[2] }}>
        <Text style={[theme.type("body.strong"), { color: theme.color.text.primary }]}>
          {title}
        </Text>
        <Text style={[theme.type("caption.sm"), { color: theme.color.text.muted }]}>{body}</Text>
      </View>
      <StatusPill label={statusLabel} tone={tone} compact />
      <ChevronRight size={theme.size.iconMd} color={theme.color.text.muted} />
    </Pressable>
  );
}

export function MenuTile({
  icon: Icon,
  label,
  hint,
  onPress,
  disabled = false,
}: {
  icon: LucideIcon;
  label: string;
  hint?: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hint ? `${label}. ${hint}` : label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        flexGrow: 1,
        flexBasis: "46%",
        minWidth: 0,
        minHeight: 84,
        padding: theme.spacing[12],
        gap: theme.spacing[4],
        borderRadius: theme.radius.md,
        borderWidth: 1,
        borderColor: theme.color.border.default,
        backgroundColor: pressed ? theme.color.bg.hover : theme.color.surface.sheet,
        opacity: disabled ? 0.55 : 1,
      })}
    >
      <Icon size={theme.size.iconLg} color={theme.color.accent.teal} />
      <Text
        numberOfLines={1}
        style={[theme.type("body.strong"), { color: theme.color.text.primary }]}
      >
        {label}
      </Text>
      {hint ? (
        <Text
          numberOfLines={1}
          style={[theme.type("caption.sm"), { color: theme.color.text.muted }]}
        >
          {hint}
        </Text>
      ) : null}
    </Pressable>
  );
}
