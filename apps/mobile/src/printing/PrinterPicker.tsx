import { useEffect, useRef, type ComponentRef } from "react";
import {
  AccessibilityInfo,
  findNodeHandle,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Notice } from "@/src/components/forms";
import { Button } from "@/src/components/ui";
import type { PrinterDevice } from "@/src/printing/bluetooth-transport";
import { EmptyState, LoadingState, RecordRow } from "@/src/ui";
import { elevationStyle } from "@/src/ui/elevation";
import { useTheme } from "@/src/theme/ThemeProvider";

/**
 * Bonded-printer picker for direct ESC/POS printing.
 *
 * Only devices already paired in Android Settings are listed: SPP pairing is
 * an OS responsibility, and silently pairing from the app would hide security
 * prompts. Loading, empty, permission/adapter-error, and printing states are
 * mutually exclusive so the sheet never claims "no printers" while it is still
 * searching or when the real cause is a denied permission.
 */
export function PrinterPicker({
  visible,
  printers,
  loading = false,
  busy = false,
  error,
  onSelect,
  onClose,
  onRefresh,
}: {
  visible: boolean;
  printers: PrinterDevice[];
  loading?: boolean;
  busy?: boolean;
  error?: string | null;
  onSelect: (printer: PrinterDevice) => void;
  onClose: () => void;
  onRefresh: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const titleRef = useRef<ComponentRef<typeof Text>>(null);

  useEffect(() => {
    if (!visible) return;
    const node = findNodeHandle(titleRef.current);
    if (node) AccessibilityInfo.setAccessibilityFocus(node);
  }, [visible]);

  const refreshing = loading || busy;
  const refreshLabel = loading
    ? "Mencari printer…"
    : busy
      ? "Mencetak…"
      : "Muat ulang";
  const showEmpty = !loading && !error && printers.length === 0;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: theme.color.overlay.scrim }}>
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          onPress={onClose}
          style={{ flex: 1 }}
        />
        <View
          accessibilityViewIsModal
          accessibilityLabel="Pilih printer"
          style={{
            backgroundColor: theme.color.surface.sheet,
            borderTopLeftRadius: theme.radius.xl,
            borderTopRightRadius: theme.radius.xl,
            borderWidth: 1,
            borderColor: theme.color.border.default,
            paddingTop: theme.spacing[8],
            maxHeight: "85%",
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
          <ScrollView
            style={{ flexShrink: 1 }}
            contentContainerStyle={{
              padding: theme.spacing[16],
              paddingTop: theme.spacing[8],
              gap: theme.spacing[12],
            }}
            keyboardShouldPersistTaps="handled"
          >
            <View style={{ gap: theme.spacing[4] }}>
              <Text
                ref={titleRef}
                accessibilityRole="header"
                style={[theme.type("section"), { color: theme.color.text.primary }]}
              >
                Pilih printer
              </Text>
              <Text style={[theme.type("caption.sm"), { color: theme.color.text.muted }]}>
                Printer harus sudah dipasangkan di Pengaturan Bluetooth Android. Hanya perangkat
                kelas printer yang ditampilkan. Ukuran kertas 58 mm atau 80 mm mengikuti
                pengaturan outlet.
              </Text>
            </View>

            {error ? <Notice tone="danger" message={error} /> : null}
            {busy ? <LoadingState label="Mencetak struk…" /> : null}
            {loading ? <LoadingState label="Mencari printer…" /> : null}

            {showEmpty ? (
              <EmptyState
                title="Belum ada printer"
                body="Pasangkan printer ESC/POS di Pengaturan Bluetooth Android, lalu muat ulang daftar ini. Perangkat lain tidak ditampilkan."
              />
            ) : null}

            {!loading && !error && printers.length > 0 ? (
              <View>
                {printers.map((printer) => (
                  <RecordRow
                    key={printer.address}
                    title={printer.name}
                    subtitle={printer.address}
                    accessibilityLabel={`Cetak ke ${printer.name}`}
                    accessibilityHint={printer.address}
                    disabled={refreshing}
                    busy={refreshing}
                    showChevron
                    onPress={() => onSelect(printer)}
                  />
                ))}
              </View>
            ) : null}
          </ScrollView>

          <View
            style={{
              flexDirection: "row",
              gap: theme.spacing[8],
              paddingHorizontal: theme.spacing[16],
              paddingTop: theme.spacing[12],
              paddingBottom: Math.max(theme.spacing[16], insets.bottom),
              borderTopWidth: 1,
              borderTopColor: theme.color.border.subtle,
            }}
          >
            <Button
              label={refreshLabel}
              variant="secondary"
              onPress={onRefresh}
              loading={refreshing}
              disabled={refreshing}
              style={{ flex: 1 }}
            />
            <Button
              label="Tutup"
              variant="ghost"
              onPress={onClose}
              disabled={refreshing}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}
