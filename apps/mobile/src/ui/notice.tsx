import type { ReactNode } from "react";
import { Text, View } from "react-native";

import { useTheme } from "@/src/theme/ThemeProvider";

/**
 * Meja v6 inline notice. Tone selects the status palette and the live-region
 * urgency; the message is always visible text, so colour is never the only
 * signal. It is the notice for this migration; legacy `forms.Notice`
 * consumers stay until their own screen is migrated.
 */
export function Notice({
  tone,
  title,
  message,
  action,
}: {
  tone: "info" | "warning" | "danger" | "success" | "neutral";
  title?: string;
  message: string;
  action?: ReactNode;
}) {
  const theme = useTheme();
  const colors = theme.color.status[tone];
  return (
    <View
      accessibilityLiveRegion={tone === "danger" ? "assertive" : "polite"}
      style={{
        backgroundColor: colors.bg,
        borderColor: colors.border,
        borderWidth: theme.border.width.hairline,
        borderRadius: theme.radius.md,
        padding: theme.spacing[12],
        gap: theme.spacing[4],
      }}
    >
      {title ? (
        <Text style={[theme.type("body.strong"), { color: colors.fg }]}>{title}</Text>
      ) : null}
      <Text style={[theme.type("body"), { color: colors.fg }]}>{message}</Text>
      {action}
    </View>
  );
}
