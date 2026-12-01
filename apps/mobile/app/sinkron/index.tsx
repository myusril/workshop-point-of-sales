import { useRouter } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { getRuntime } from "@/src/providers/runtime";
import { useSync } from "@/src/providers/SyncProvider";
import { Notice } from "@/src/components/forms";
import { Button, Card, TextLink } from "@/src/components/ui";
import { makeItemDue, makeQueueDue, requeueItem } from "@/src/db/repository";
import { outboxStatusLabel } from "@/src/domain/status";
import { formatWibTimestamp } from "@/src/format";
import {
  EmptyState,
  FrameHeader,
  Money,
  Screen,
  SectionHeader,
  StatusPill,
} from "@/src/ui";
import { useTheme } from "@/src/theme/ThemeProvider";

/**
 * Sync queue (DESIGN §7.5). Each row states its own state, retry time, and last
 * error; a conflict row links to a decision and never disappears from a retry.
 */

export default function SinkronScreen() {
  const theme = useTheme();
  const router = useRouter();
  const runtime = getRuntime();
  const {
    online,
    syncing,
    queue,
    pendingTotal,
    conflicts,
    failed,
    foreignPending,
    preservedPending,
    outletUnavailable,
    lastError,
    lastSummary,
    runNow,
    reload,
    refreshCache,
  } = useSync();
  const [message, setMessage] = useState<string | null>(null);

  const rows = [...queue]
    .reverse()
    .filter((row) => row.state !== "APPLIED" && row.state !== "VOIDED");

  async function syncNow() {
    setMessage(null);
    if (!online) {
      setMessage("Penyinkronan memerlukan koneksi. Antrean tetap tersimpan di perangkat.");
      return;
    }
    await makeQueueDue(runtime.db, new Date().toISOString());
    await reload();
    await runNow(true);
  }

  async function retryOne(clientKey: string) {
    if (!online) {
      setMessage("Kirim ulang memerlukan koneksi.");
      return;
    }
    await makeItemDue(runtime.db, clientKey, new Date().toISOString());
    await requeueItem(runtime.db, clientKey, new Date().toISOString());
    await reload();
    await runNow(true);
  }

  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={{ flex: 1, backgroundColor: theme.color.surface.canvas }}
    >
      <FrameHeader
        title="Sinkronisasi"
        subtitle={online ? "Online" : "Offline"}
        onBack={() => router.back()}
      />
      <Screen edges={[]} style={{ paddingBottom: theme.spacing[24] }}>
        {!online && !outletUnavailable ? (
          <Notice
            tone="warning"
            message="Anda offline. Transaksi baru tetap bisa dibuat; antrean dikirim otomatis saat koneksi kembali."
          />
        ) : null}
        {lastError ? <Notice tone="danger" message={lastError} /> : null}
        {foreignPending > 0 ? (
          <Notice
            tone="warning"
            message={`${foreignPending} transaksi dari outlet lain menunggu sinkron. Ganti ke outlet tersebut untuk mengirimnya; transaksi ini tidak hilang.`}
          />
        ) : null}
        {message ? <Notice tone="neutral" message={message} /> : null}

        <SectionHeader>Sisa pekerjaan</SectionHeader>
        <Card>
          <Text style={[theme.type("body"), { color: theme.color.text.secondary }]}>
            {outletUnavailable
              ? preservedPending > 0
                ? `${preservedPending} transaksi tersimpan untuk outlet yang tidak aktif. Pilih outlet aktif di Lainnya untuk mengirimnya; transaksi ini tidak hilang.`
                : "Tidak ada transaksi menunggu."
              : pendingTotal + foreignPending === 0
                ? "Tidak ada transaksi menunggu."
                : `${pendingTotal + foreignPending} transaksi menunggu · ${conflicts} perlu tinjauan · ${failed} gagal permanen · ${foreignPending} dari outlet lain.`}
          </Text>
          {lastSummary ? (
            <Text style={[theme.type("caption.sm"), { color: theme.color.text.muted }]}>
              Percobaan terakhir: {lastSummary.applied} tersinkron, {lastSummary.conflicts} konflik,{" "}
              {lastSummary.retries} dicoba ulang, {lastSummary.failed} gagal.
            </Text>
          ) : null}
          <Button
            label={syncing ? "Mengirim…" : "Sinkronkan sekarang"}
            onPress={() => void syncNow()}
            loading={syncing}
            disabled={!online || outletUnavailable}
          />
          {outletUnavailable ? (
            <Text style={[theme.type("caption.sm"), { color: theme.color.text.muted }]}>
              Sinkronisasi memerlukan outlet aktif. Pilih outlet di Lainnya.
            </Text>
          ) : null}
          <TextLink
            label="Muat ulang katalog, pelanggan, dan stok"
            onPress={() => {
              if (!online) {
                setMessage("Muat ulang data memerlukan koneksi.");
                return;
              }
              if (outletUnavailable) {
                setMessage("Pilih outlet aktif di Lainnya sebelum memuat data.");
                return;
              }
              void refreshCache().catch(() =>
                setMessage("Data gagal dimuat. Periksa jaringan lalu coba lagi."),
              );
            }}
          />
        </Card>

        <SectionHeader>Antrean</SectionHeader>
        {outletUnavailable ? (
          <>
            <EmptyState
              title="Antrean outlet tidak aktif"
              body={
                preservedPending > 0
                  ? `${preservedPending} transaksi tersimpan untuk outlet yang tidak aktif. Antrean disembunyikan di perangkat bersama; pilih outlet aktif di Lainnya untuk melihat dan mengirimnya.`
                  : "Tidak ada transaksi tersimpan. Pilih outlet aktif di Lainnya untuk melihat antrean outlet tersebut."
              }
            />
            <TextLink label="Pilih outlet di Lainnya" onPress={() => router.push("/lainnya")} />
          </>
        ) : rows.length === 0 ? (
          <EmptyState
            title="Antrean kosong"
            body="Tidak ada penjualan yang menunggu. Transaksi yang sudah tersinkron ada di tab Pesanan."
          />
        ) : (
          rows.map((row) => {
            const status = outboxStatusLabel(row.state);
            return (
              <View
                key={row.clientKey}
                style={{
                  paddingVertical: theme.spacing[12],
                  borderBottomWidth: 1,
                  borderBottomColor: theme.color.border.subtle,
                  gap: theme.spacing[4],
                }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: theme.spacing[8],
                  }}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      theme.type("body.strong"),
                      { color: theme.color.text.primary, flexShrink: 1 },
                    ]}
                  >
                    {row.serverOrderNumber ?? row.display.localNumber}
                  </Text>
                  <StatusPill label={status.label} tone={status.tone} compact />
                </View>
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <Text
                    numberOfLines={1}
                    style={[
                      theme.type("caption.sm"),
                      { color: theme.color.text.muted, flexShrink: 1 },
                    ]}
                  >
                    {formatWibTimestamp(row.deviceRecordedAt)} · percobaan {row.attemptCount}
                  </Text>
                  <Money value={BigInt(row.display.total)} size="body.strong" />
                </View>
                {row.state === "RETRY" && row.nextAttemptAt ? (
                  <Text style={[theme.type("caption.sm"), { color: theme.color.status.warning.fg }]}>
                    Berikutnya: {formatWibTimestamp(row.nextAttemptAt)}
                  </Text>
                ) : null}
                {row.lastError ? (
                  <Text style={[theme.type("caption.sm"), { color: theme.color.status.danger.fg }]}>
                    {row.lastError}
                  </Text>
                ) : null}
                {row.conflict ? (
                  <Text style={[theme.type("caption.sm"), { color: theme.color.status.danger.fg }]}>
                    {row.conflict.message}
                  </Text>
                ) : null}
                <View style={{ flexDirection: "row", gap: theme.spacing[8], flexWrap: "wrap" }}>
                  {row.state === "CONFLICT" ? (
                    <Button
                      label="Tinjau konflik"
                      variant="secondary"
                      onPress={() => router.push(`/konflik/${row.clientKey}`)}
                      style={{ flex: 1 }}
                    />
                  ) : null}
                  {row.state === "RETRY" || row.state === "FAILED" ? (
                    <Button
                      label="Kirim ulang"
                      variant="secondary"
                      onPress={() => void retryOne(row.clientKey)}
                      disabled={!online}
                      style={{ flex: 1 }}
                    />
                  ) : null}
                  <Button
                    label="Lihat struk"
                    variant="ghost"
                    onPress={() => router.push(`/jual/struk/${row.clientKey}`)}
                    style={{ flex: 1 }}
                  />
                </View>
              </View>
            );
          })
        )}
      </Screen>
    </SafeAreaView>
  );
}
