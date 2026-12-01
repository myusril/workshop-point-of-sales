import * as Dialog from "@rn-primitives/dialog";
import { X } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";

import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "@/src/theme/ThemeProvider";
import { elevationStyle } from "./elevation";

/**
 * Bottom sheet built on `@rn-primitives/dialog`, so focus is trapped while open,
 * Android back closes it, and focus returns to the trigger. The cart sheet is
 * capped at 82% of the viewport and never grows past the keyboard-inset area.
 */

export function Sheet({
  visible,
  onClose,
  title,
  children,
  footer,
  testID,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  testID?: string;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Dialog.Root
      open={visible}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: theme.color.overlay.scrim,
          }}
        />
        <Dialog.Content
          testID={testID}
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            maxHeight: theme.size.cartSheetMax,
            backgroundColor: theme.color.surface.sheet,
            borderTopLeftRadius: theme.radius.xl,
            borderTopRightRadius: theme.radius.xl,
            borderWidth: 1,
            borderColor: theme.color.border.default,
            ...elevationStyle(theme, "3"),
          }}
        >
          <View style={{ paddingTop: theme.spacing[8], alignItems: "center" }}>
            <View
              style={{
                width: 40,
                height: 4,
                borderRadius: theme.radius.xs,
                backgroundColor: theme.color.border.default,
              }}
            />
          </View>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: theme.spacing[8],
              paddingHorizontal: theme.spacing[16],
              paddingVertical: theme.spacing[8],
              borderBottomWidth: 1,
              borderBottomColor: theme.color.border.subtle,
            }}
          >
            <Dialog.Title style={[theme.type("section"), { color: theme.color.text.primary, flex: 1 }]}>
              {title}
            </Dialog.Title>
            <Dialog.Close asChild>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Tutup"
                hitSlop={theme.spacing[8]}
                style={{
                  minWidth: theme.size.targetMobile,
                  minHeight: theme.size.targetMobile,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <X size={theme.size.iconLg} color={theme.color.text.secondary} />
              </Pressable>
            </Dialog.Close>
          </View>
          <ScrollView
            style={{ flexShrink: 1 }}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              padding: theme.spacing[16],
              gap: theme.spacing[12],
              paddingBottom: theme.spacing[24],
            }}
          >
            {children}
          </ScrollView>
          {footer ? (
            <View
              style={{
                paddingHorizontal: theme.spacing[16],
                paddingTop: theme.spacing[12],
                paddingBottom: Math.max(theme.spacing[16], insets.bottom),
                borderTopWidth: 1,
                borderTopColor: theme.color.border.subtle,
                backgroundColor: theme.color.surface.sheet,
              }}
            >
              {footer}
            </View>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export interface SummaryItem {
  key: string;
  label: string;
  value: string | null;
  hint?: string;
  tone?: "default" | "warning" | "danger";
}

export function SummaryStrip({
  items,
  label = "Ringkasan",
}: {
  items: SummaryItem[];
  label?: string;
}) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const columns = width < 480 ? 1 : width < 1200 ? 2 : 4;
  const basis = columns === 1 ? "100%" : columns === 2 ? "46%" : "22%";
  return (
    <View
      accessibilityLabel={label}
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        gap: theme.spacing[8],
      }}
    >
      {items.map((item) => {
        const colors =
          item.tone === "danger"
            ? theme.color.status.danger
            : item.tone === "warning"
              ? theme.color.status.warning
              : theme.color.status.neutral;
        return (
          <View
            key={item.key}
            accessibilityLabel={`${item.label}: ${item.value ?? "tidak tersedia"}`}
            style={{
              flexGrow: 1,
              flexBasis: basis,
              minWidth: 0,
              padding: theme.spacing[12],
              borderRadius: theme.radius.md,
              borderWidth: 1,
              borderColor:
                item.tone === "default" || item.tone === undefined
                  ? theme.color.border.default
                  : colors.border,
              backgroundColor: theme.color.surface.sheet,
              gap: theme.spacing[2],
            }}
          >
            <Text style={[theme.type("caption.sm"), { color: theme.color.text.muted }]}>
              {item.label}
            </Text>
            <Text
              numberOfLines={1}
              style={[
                theme.type("summary.value"),
                {
                  color:
                    item.value === null
                      ? theme.color.text.muted
                      : item.tone && item.tone !== "default"
                        ? colors.fg
                        : theme.color.text.primary,
                  fontVariant: ["tabular-nums"],
                },
              ]}
            >
              {item.value ?? "—"}
            </Text>
            {item.hint ? (
              <Text
                numberOfLines={1}
                style={[theme.type("caption.sm"), { color: theme.color.text.muted }]}
              >
                {item.hint}
              </Text>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
