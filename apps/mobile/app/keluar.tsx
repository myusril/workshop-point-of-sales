import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth } from "@/src/providers/AuthProvider";
import { Field, Notice } from "@/src/components/forms";
import { Button } from "@/src/components/ui";
import { ActionBar, FrameHeader, Screen, SectionHeader } from "@/src/ui";
import { useTheme } from "@/src/theme/ThemeProvider";

/**
 * Last-resort sign-out when the device still holds unsynced sales. The reason
 * gate and the explicit destructive label make the loss of the queue a conscious
 * decision; the queue and every cached personal record are deleted afterwards.
 */
export default function KeluarScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { signOut } = useAuth();
  const params = useLocalSearchParams<{ pending?: string }>();
  const pending = Number.parseInt(params.pending ?? "0", 10) || 0;
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reasonReady = reason.trim().length >= 10;

  async function confirm() {
    if (reason.trim().length < 10) {
      setError("Alasan minimal 10 karakter.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signOut({ discardUnsynced: true });
      router.replace("/masuk");
    } catch {
      setError("Keluar gagal. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView
      edges={["top"]}
      style={{ flex: 1, backgroundColor: theme.color.surface.canvas }}
    >
      <FrameHeader title="Keluar dan hapus data lokal" onBack={() => router.back()} />
      <Screen scroll edges={[]} style={{ paddingBottom: theme.spacing[24] }}>
        <View
          style={{
            width: "100%",
            maxWidth: 560,
            alignSelf: "center",
            gap: theme.spacing[12],
          }}
        >
          <Notice
            tone="danger"
            title={`${pending} transaksi belum tersinkron`}
            message="Keluar sekarang akan menghapus antrean, struk lokal, data pelanggan, dan kendaraan dari perangkat. Tindakan ini tidak dapat dibatalkan."
          />
          <SectionHeader>Alasan keluar</SectionHeader>
          <Field
            label="Alasan (wajib)"
            value={reason}
            onChangeText={setReason}
            placeholder="Contoh: perangkat dikembalikan ke pemilik"
            multiline
            maxLength={500}
            error={error}
          />
          <Text style={[theme.type("caption.sm"), { color: theme.color.text.muted }]}>
            Sinkronkan antrean sebelum keluar untuk menghindari kehilangan transaksi yang sudah
            dibayar pelanggan.
          </Text>
        </View>
      </Screen>
      <ActionBar
        note={
          reasonReady ? null : "Isi alasan minimal 10 karakter untuk mengaktifkan tombol keluar."
        }
      >
        <Button
          label={busy ? "Menghapus…" : "Keluar dan hapus data lokal"}
          variant="danger"
          onPress={() => void confirm()}
          loading={busy}
          disabled={!reasonReady}
        />
        <View style={{ flexDirection: "row", gap: theme.spacing[8] }}>
          <Button
            label="Sinkronkan dulu"
            variant="secondary"
            onPress={() => router.replace("/sinkron")}
            style={{ flex: 1 }}
          />
          <Button label="Tetap di sini" variant="ghost" onPress={() => router.back()} style={{ flex: 1 }} />
        </View>
      </ActionBar>
    </SafeAreaView>
  );
}
