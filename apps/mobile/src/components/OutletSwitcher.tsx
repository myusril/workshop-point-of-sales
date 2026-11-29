import type { OutletSummary } from "@workshop-pos/contracts";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { Notice, SectionTitle } from "@/src/components/forms";
import { Card, TextLink } from "@/src/components/ui";
import { useTheme } from "@/src/theme/ThemeProvider";

/**
 * The only outlet chooser on the device. It appears when a switch is possible
 * (more than one active outlet) or when the pinned outlet became unavailable and
 * the user must recover. Single-outlet users keep no switcher. Rows reuse the
 * payment method radio pattern: 56 dp target, selected border/surface plus a
 * reserved check slot and text cue, wrapped names, and a visible reason when the
 * action is blocked.
 */

export function OutletSwitcher({
  outlets,
  activeOutletId,
  unavailable,
  switchingId,
  online,
  pendingCount,
  onSelect,
  onOpenQueue,
}: {
  outlets: readonly OutletSummary[];
  activeOutletId: string | null;
  unavailable: boolean;
  switchingId: string | null;
  online: boolean;
  pendingCount: number;
  onSelect: (outletId: string) => void;
  onOpenQueue?: () => void;
}) {
  const theme = useTheme();
  const busyName = outlets.find((outlet) => outlet.id === switchingId)?.name ?? null;
  const blocked = switchingId !== null || !online;

  if (!unavailable && outlets.length <= 1) return null;

  return (
    <Card>
      <SectionTitle>Outlet</SectionTitle>
      {unavailable ? (
        <Notice
          tone="warning"
          title="Outlet aktif tidak tersedia"
          message={
            outlets.length > 0
              ? "Outlet yang Anda pakai sudah tidak aktif atau tidak lagi ditugaskan. Pilih outlet aktif di bawah untuk melanjutkan. Antrean outlet tersebut tetap tersimpan di perangkat."
              : "Akun Anda belum memiliki outlet aktif. Hubungi Pemilik untuk menugaskan outlet."
          }
        />
      ) : null}
      {outlets.length > 0 ? (
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel="Pilih outlet aktif"
          style={{ gap: theme.spacing[8] }}
        >
          {outlets.map((outlet) => {
            const selected = outlet.id === activeOutletId;
            const switching = outlet.id === switchingId;
            const dimmed = blocked && !switching;
            return (
              <Pressable
                key={outlet.id}
                accessibilityRole="radio"
                accessibilityLabel={`Outlet ${outlet.name}${selected ? ", aktif" : ""}`}
                accessibilityHint={
                  !online && !selected ? "Ganti outlet memerlukan koneksi." : undefined
                }
                accessibilityState={{
                  checked: selected,
                  disabled: blocked && !switching,
                  busy: switching,
                }}
                disabled={blocked && !switching}
                onPress={() => onSelect(outlet.id)}
                style={{
                  minHeight: theme.size.primaryMobile,
                  borderRadius: theme.radius.md,
                  borderWidth: selected ? 2 : 1,
                  borderColor: selected
                    ? theme.color.accent.default
                    : theme.color.border.default,
                  backgroundColor: selected
                    ? theme.color.accent.subtle
                    : theme.color.bg.surface,
                  paddingHorizontal: theme.spacing[12],
                  flexDirection: "row",
                  alignItems: "center",
                  gap: theme.spacing[8],
                }}
              >
                <Text
                  style={[
                    theme.type("body.strong"),
                    {
                      color: dimmed ? theme.color.text.disabled : theme.color.text.primary,
                      flex: 1,
                      flexShrink: 1,
                    },
                  ]}
                >
                  {outlet.name}
                </Text>
                {switching ? (
                  <ActivityIndicator
                    accessibilityLabel={`Memuat outlet ${outlet.name}`}
                    color={theme.color.accent.default}
                  />
                ) : (
                  <View style={{ width: theme.size.iconLg, alignItems: "center" }}>
                    <Text
                      style={{
                        color: selected ? theme.color.accent.default : theme.color.border.strong,
                        ...theme.type("title.md"),
                      }}
                    >
                      {selected ? "\u2713" : ""}
                    </Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {!online ? (
        <Text style={[theme.type("caption"), { color: theme.color.text.muted }]}>
          Ganti outlet memerlukan koneksi; outlet saat ini tidak berubah.
        </Text>
      ) : pendingCount > 0 ? (
        <Text style={[theme.type("caption"), { color: theme.color.status.warning.fg }]}>
          {`Ganti outlet terkunci selama ${pendingCount} transaksi menunggu sinkron. Sinkronkan dulu untuk berganti.`}
        </Text>
      ) : null}
      {pendingCount > 0 && onOpenQueue ? (
        <TextLink label="Buka antrean" onPress={onOpenQueue} />
      ) : null}
      {busyName ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[theme.type("caption"), { color: theme.color.text.muted }]}
        >
          {`Memuat data ${busyName}…`}
        </Text>
      ) : null}
    </Card>
  );
}
