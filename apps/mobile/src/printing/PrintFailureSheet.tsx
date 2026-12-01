import { Modal, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/src/components/ui";
import { elevationStyle } from "@/src/ui/elevation";
import { useTheme } from "@/src/theme/ThemeProvider";

/**
 * Designed print-failure sheet (DESIGN §7.6, H5).
 *
 * Replaces the old inline raw-transport notice: the message is the designed
 * Bahasa copy, and sharing/PDF stay available without internet while a printer
 * is unreachable. The sheet never blocks the receipt preview behind it.
 */
export function PrintFailureSheet({
  visible,
  message,
  busy = null,
  onRetry,
  onPdf,
  onShare,
  onClose,
}: {
  visible: boolean;
  message: string;
  busy?: "PDF" | "SHARE" | null;
  onRetry: () => void;
  onPdf: () => void;
  onShare: () => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const disabled = busy !== null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View
        style={{
          flex: 1,
          justifyContent: "flex-end",
          backgroundColor: theme.color.overlay.scrim,
        }}
      >
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          onPress={onClose}
          style={{ flex: 1 }}
        />
        <View
          accessibilityViewIsModal
          accessibilityLabel="Printer tidak terhubung"
          style={{
            backgroundColor: theme.color.surface.sheet,
            borderTopLeftRadius: theme.radius.xl,
            borderTopRightRadius: theme.radius.xl,
            borderWidth: 1,
            borderColor: theme.color.border.default,
            paddingTop: theme.spacing[8],
            ...elevationStyle(theme, "3"),
          }}
        >
          <View style={{ alignItems: "center" }}>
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
              paddingHorizontal: theme.spacing[16],
              paddingTop: theme.spacing[8],
              paddingBottom: Math.max(theme.spacing[24], insets.bottom),
              gap: theme.spacing[12],
            }}
          >
            <Text
              accessibilityRole="header"
              style={[theme.type("section"), { color: theme.color.text.primary }]}
            >
              Struk belum tercetak
            </Text>
            <Text
              accessibilityLiveRegion="polite"
              style={[theme.type("body"), { color: theme.color.text.secondary }]}
            >
              {message}
            </Text>
            <Text style={[theme.type("caption.sm"), { color: theme.color.text.muted }]}>
              Simpan PDF dan Bagikan struk tetap bisa dipakai tanpa internet.
            </Text>
            <View style={{ gap: theme.spacing[8] }}>
              <Button label="Coba lagi" onPress={onRetry} disabled={disabled} />
              <View style={{ flexDirection: "row", gap: theme.spacing[8] }}>
                <Button
                  label={busy === "PDF" ? "Menyimpan…" : "Simpan PDF"}
                  variant="secondary"
                  onPress={onPdf}
                  loading={busy === "PDF"}
                  disabled={disabled && busy !== "PDF"}
                  style={{ flex: 1 }}
                />
                <Button
                  label={busy === "SHARE" ? "Membagikan…" : "Bagikan struk"}
                  variant="secondary"
                  onPress={onShare}
                  loading={busy === "SHARE"}
                  disabled={disabled && busy !== "SHARE"}
                  style={{ flex: 1 }}
                />
              </View>
              <Button label="Tutup" variant="ghost" onPress={onClose} />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}
