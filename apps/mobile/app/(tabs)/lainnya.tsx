import { useRouter } from "expo-router";
import Constants from "expo-constants";
import { useState } from "react";
import { Alert, Pressable, ScrollView, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { STAFF_ROLE_LABELS } from "@/src/domain/order-labels";
import { QueueNotEmptyError, useAuth } from "@/src/providers/AuthProvider";
import { useSync } from "@/src/providers/SyncProvider";
import { SyncChip } from "@/src/components/chrome";
import { Divider, Notice } from "@/src/components/forms";
import { OutletSwitcher } from "@/src/components/OutletSwitcher";
import { Card, TextLink } from "@/src/components/ui";
import { FrameHeader, SectionHeader } from "@/src/ui";
import { useTheme } from "@/src/theme/ThemeProvider";

export default function LainnyaScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { session, activeOutletId, outletUnavailable, message, clearMessage, signOut, lock, hasPin, switchOutlet, pendingCount } = useAuth();
  const { online, pendingTotal, conflicts, failed, syncing, foreignPending, preservedPending, refreshCache } = useSync();
  const [switchingId, setSwitchingId] = useState<string | null>(null);

  async function handleSignOut() {
    const pending = await pendingCount();
    if (pending > 0) {
      Alert.alert(
        `${pending} transaksi belum tersinkron`,
        "Keluar akan menghapus antrean dan data pelanggan di perangkat. Sinkronkan dulu bila memungkinkan.",
        [
          { text: "Sinkronkan dulu", onPress: () => router.push("/sinkron") },
          { text: "Tetap di sini", style: "cancel" },
          {
            text: "Keluar dan hapus data lokal",
            style: "destructive",
            onPress: () => router.push({ pathname: "/keluar", params: { pending: String(pending) } }),
          },
        ],
      );
      return;
    }
    Alert.alert("Keluar dari perangkat?", "Data pelanggan dan sesi lokal akan dihapus.", [
      { text: "Batal", style: "cancel" },
      {
        text: "Keluar",
        style: "destructive",
        onPress: () => {
          void signOut({ discardUnsynced: true });
        },
      },
    ]);
  }

  const outlets = session?.outlets ?? [];

  async function handleSwitchOutlet(outletId: string) {
    if (switchingId || outletId === activeOutletId) return;
    if (!online) {
      Alert.alert(
        "Tidak bisa berganti outlet",
        "Anda sedang offline. Berganti outlet memerlukan koneksi agar data outlet baru dapat dimuat; outlet saat ini tidak diubah.",
        [{ text: "Mengerti" }],
      );
      return;
    }
    setSwitchingId(outletId);
    try {
      const result = await switchOutlet(outletId);
      if (!result.outletId) {
        Alert.alert(
          "Outlet tidak tersedia",
          "Outlet tujuan tidak aktif. Pilih outlet aktif lain yang tersedia.",
          [{ text: "Mengerti" }],
        );
        return;
      }
      const outletName = outlets.find((outlet) => outlet.id === result.outletId)?.name;
      const successMessage = outletName
        ? `Outlet diganti ke ${outletName}. Data lokal dimuat ulang.`
        : "Outlet diganti. Data lokal dimuat ulang.";
      try {
        await refreshCache(result.outletId);
        Alert.alert("Outlet diganti", successMessage, [{ text: "Mengerti" }]);
      } catch {
        Alert.alert(
          "Outlet diganti",
          "Outlet aktif sudah berganti, tetapi data outlet baru belum termuat di perangkat.",
          [
            {
              text: "Muat ulang",
              onPress: () => {
                void refreshCache(result.outletId ?? undefined).catch(() => {
                  Alert.alert(
                    "Data gagal dimuat",
                    "Periksa jaringan lalu coba lagi. Outlet aktif sudah berganti.",
                    [{ text: "Mengerti" }],
                  );
                });
              },
            },
            { text: "Mengerti", style: "cancel" },
          ],
        );
      }
    } catch (error) {
      if (error instanceof QueueNotEmptyError) {
        Alert.alert(
          `${error.pending} transaksi belum tersinkron`,
          "Sinkronkan atau selesaikan antrean outlet ini sebelum berganti outlet. Antrean tetap tersimpan.",
          [
            { text: "Buka antrean", onPress: () => router.push("/sinkron") },
            { text: "Tetap di sini", style: "cancel" },
          ],
        );
        return;
      }
      const failureMessage =
        error instanceof Error && error.message.trim().length > 0
          ? `Outlet tidak berubah. ${error.message}`
          : "Outlet tidak berubah. Periksa koneksi lalu coba lagi.";
      Alert.alert("Gagal berganti outlet", failureMessage, [
        { text: "Coba lagi", onPress: () => void handleSwitchOutlet(outletId) },
        { text: "Tutup", style: "cancel" },
      ]);
    } finally {
      setSwitchingId(null);
    }
  }

  const outletSwitcher = (
    <OutletSwitcher
      outlets={outlets}
      activeOutletId={activeOutletId}
      unavailable={outletUnavailable}
      switchingId={switchingId}
      online={online}
      pendingCount={pendingTotal}
      onSelect={(outletId) => void handleSwitchOutlet(outletId)}
      onOpenQueue={() => router.push("/sinkron")}
    />
  );

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: theme.color.surface.canvas }}>
      <FrameHeader
        title="Lainnya"
        subtitle={
          session
            ? `${session.user.name} · ${STAFF_ROLE_LABELS[session.user.role] ?? session.user.role}`
            : null
        }
        right={
          <SyncChip
            online={online}
            syncing={syncing}
            queued={outletUnavailable ? preservedPending : pendingTotal + foreignPending}
            conflicts={conflicts}
            failed={failed}
            onPress={() => router.push("/sinkron")}
            onFrame
          />
        }
      />
      <ScrollView contentContainerStyle={{ padding: theme.spacing[16], gap: theme.spacing[12] }}>
        {outletUnavailable ? outletSwitcher : null}
        {message ? (
          <Notice
            tone="danger"
            message={message}
            action={<TextLink label="Tutup" onPress={clearMessage} />}
          />
        ) : null}
        {!online ? (
          <Notice
            tone="warning"
            message="Anda offline. Laporan, tambah pelanggan, dan pengaturan outlet memerlukan koneksi."
          />
        ) : null}
        {foreignPending > 0 ? (
          <Notice
            tone="warning"
            message={`${foreignPending} transaksi dari outlet lain menunggu sinkron. Ganti ke outlet tersebut untuk mengirimnya.`}
          />
        ) : null}

        <Card>
          <SectionHeader>Sinkronisasi</SectionHeader>
          <Text style={[theme.type("body"), { color: theme.color.text.secondary }]}>
            {outletUnavailable
              ? preservedPending > 0
                ? `${preservedPending} transaksi tersimpan untuk outlet yang tidak aktif. Pilih outlet aktif di bawah agar dapat dikirim.`
                : "Tidak ada transaksi tertunda. Pilih outlet aktif di bawah untuk melanjutkan."
              : pendingTotal + foreignPending > 0
                ? `${pendingTotal + foreignPending} transaksi menunggu (${foreignPending} dari outlet lain), ${conflicts} perlu tinjauan.`
                : "Semua transaksi di perangkat sudah tersinkron."}
          </Text>
          <TextLink label="Buka antrean sinkronisasi" onPress={() => router.push("/sinkron")} />
        </Card>

        <Card>
          <SectionHeader>Data</SectionHeader>
          <NavRow label="Pelanggan" onPress={() => router.push("/pelanggan")} />
          <Divider />
          <NavRow label="Kendaraan & riwayat servis" onPress={() => router.push("/kendaraan")} />
          <Divider />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Laporan penjualan, memerlukan koneksi"
            accessibilityState={{ disabled: true }}
            disabled
            style={{ minHeight: theme.size.targetMobile, justifyContent: "center", opacity: 0.55 }}
          >
            <Text style={[theme.type("body.strong"), { color: theme.color.text.primary }]}>
              Laporan penjualan
            </Text>
            <Text style={[theme.type("caption"), { color: theme.color.text.muted }]}>
              Tersedia di back-office web; tidak dihitung sebagai transaksi offline.
            </Text>
          </Pressable>
        </Card>

        {!outletUnavailable ? outletSwitcher : null}

        <Card>
          <SectionHeader>Perangkat</SectionHeader>
          {hasPin ? (
            <>
              <TextLink label="Kunci perangkat" onPress={lock} />
              <Divider />
            </>
          ) : null}
          <TextLink label="Ganti pengguna / keluar" tone="danger" onPress={() => void handleSignOut()} />
          <Text style={[theme.type("caption"), { color: theme.color.text.muted }]}>
            Versi {Constants.expoConfig?.version ?? "0.1.0"} · data lokal terhapus saat keluar.
          </Text>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

function NavRow({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        minHeight: theme.size.targetMobile,
        justifyContent: "center",
        flexDirection: "row",
        alignItems: "center",
      }}
    >
      <Text style={[theme.type("body.strong"), { color: theme.color.text.primary, flex: 1 }]}>
        {label}
      </Text>
      <Text style={{ color: theme.color.text.muted }}>{"\u203a"}</Text>
    </Pressable>
  );
}
