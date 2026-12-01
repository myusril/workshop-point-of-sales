import { orderListItemSchema, type OrderListItem } from "@workshop-pos/contracts";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth } from "@/src/providers/AuthProvider";
import { getRuntime } from "@/src/providers/runtime";
import { useSync } from "@/src/providers/SyncProvider";
import { SyncChip } from "@/src/components/chrome";
import { Notice } from "@/src/components/forms";
import { TextLink } from "@/src/components/ui";
import { listCachedOrders } from "@/src/db/repository";
import { ORDER_STATUS_LABELS, ORDER_STATUS_TONES, STAFF_ROLE_LABELS } from "@/src/domain/order-labels";
import { outboxStatusLabel } from "@/src/domain/status";
import { formatWibTimestamp } from "@/src/format";
import { EmptyState, FrameHeader, Money, SectionHeader, Skeleton, StatusPill } from "@/src/ui";
import { useTheme } from "@/src/theme/ThemeProvider";

/**
 * Pesanan tab: the device queue first (what still needs the server), then the
 * cached server list. A Mechanic sees only jobs where they are the technician;
 * every role can still inspect the local queue they created.
 */

export default function PesananScreen() {
  const theme = useTheme();
  const router = useRouter();
  const runtime = getRuntime();
  const { session, activeOutletId, outletUnavailable } = useAuth();
  const { online, queue, pendingTotal, foreignPending, preservedPending, conflicts, failed, syncing, refreshCache, cacheAt } = useSync();
  const [serverOrders, setServerOrders] = useState<OrderListItem[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [cacheError, setCacheError] = useState<string | null>(null);
  const [loadingOrders, setLoadingOrders] = useState(true);

  const loadCached = useCallback(async () => {
    const outletId = activeOutletId;
    if (!outletId) {
      setServerOrders([]);
      setLoadingOrders(false);
      return;
    }
    try {
      const rows = await listCachedOrders(runtime.db, outletId);
      const parsed: OrderListItem[] = [];
      for (const row of rows) {
        const result = orderListItemSchema.safeParse(row);
        if (result.success) parsed.push(result.data);
      }
      if (session?.user.role === "MECHANIC") {
        setServerOrders(parsed.filter((order) => order.technicianName === session.user.name));
      } else {
        setServerOrders(parsed);
      }
    } finally {
      setLoadingOrders(false);
    }
  }, [activeOutletId, runtime, session]);

  useEffect(() => {
    // Cached orders are SQLite rows; the async read sets list state once.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadCached();
  }, [loadCached, cacheAt]);

  async function refresh() {
    if (!online) {
      setCacheError("Muat ulang memerlukan koneksi. Data yang tersimpan tetap bisa dibaca.");
      return;
    }
    setRefreshing(true);
    setCacheError(null);
    try {
      await refreshCache();
      await loadCached();
    } catch {
      setCacheError("Daftar pesanan gagal dimuat. Periksa jaringan lalu coba lagi.");
    } finally {
      setRefreshing(false);
    }
  }

  // Bounded display: the queue is newest-first and keeps applied sales so a
  // receipt stays reachable; older history is replaced by the server list.
  const localRows = [...queue].reverse().slice(0, 25);

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: theme.color.surface.canvas }}>
      <FrameHeader
        title="Pesanan"
        subtitle={
          session
            ? `${STAFF_ROLE_LABELS[session.user.role] ?? session.user.role}: ${session.user.name}`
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
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: theme.spacing[16], gap: theme.spacing[12] }}
        refreshControl={
          outletUnavailable ? undefined : (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void refresh()}
              tintColor={theme.color.accent.default}
            />
          )
        }
      >
        {outletUnavailable ? (
          <>
            <Notice
              tone="warning"
              title="Outlet aktif tidak tersedia"
              message="Pesanan outlet sebelumnya tidak dimuat. Antrean transaksi yang tersimpan tetap ada; pilih outlet aktif untuk melanjutkan."
            />
            <TextLink
              label="Pilih outlet di Lainnya"
              onPress={() => router.push("/lainnya")}
            />
          </>
        ) : (
          <>
        {cacheError ? <Notice tone="warning" message={cacheError} /> : null}
        {!online ? (
          <Notice
            tone="neutral"
            message="Anda offline. Daftar berikut berasal dari data terakhir yang dimuat; detail lengkap memerlukan koneksi."
          />
        ) : null}

        <SectionHeader
          right={
            <TextLink
              label="Sinkronkan"
              onPress={() => router.push("/sinkron")}
            />
          }
        >
          Antrean & transaksi lokal ({localRows.length})
        </SectionHeader>

        {localRows.length === 0 ? (
          <EmptyState
            title="Tidak ada transaksi lokal"
            body="Penjualan yang dibuat saat offline akan muncul di sini sampai tersinkron."
          />
        ) : (
          localRows.map((row) => {
            const status = outboxStatusLabel(row.state);
            return (
              <Pressable
                key={row.clientKey}
                accessibilityRole="button"
                accessibilityLabel={`${row.display.localNumber}, ${status.label}, total ${row.display.total}`}
                onPress={() =>
                  row.state === "CONFLICT"
                    ? router.push(`/konflik/${row.clientKey}`)
                    : router.push(`/jual/struk/${row.clientKey}`)
                }
              >
                <View
                  style={{
                    paddingVertical: theme.spacing[12],
                    borderBottomWidth: 1,
                    borderBottomColor: theme.color.border.subtle,
                    gap: theme.spacing[4],
                  }}
                >
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <Text style={[theme.type("body.strong"), { color: theme.color.text.primary }]}>
                      {row.serverOrderNumber ?? row.display.localNumber}
                    </Text>
                    <StatusPill label={status.label} tone={status.tone} compact />
                  </View>
                  <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                    <Text style={[theme.type("caption"), { color: theme.color.text.muted }]}>
                      {row.display.customerName ?? "Pelanggan umum"}
                      {row.display.vehiclePlate ? ` · ${row.display.vehiclePlate}` : ""}
                      {` · ${formatWibTimestamp(row.deviceRecordedAt)}`}
                    </Text>
                    <Money value={BigInt(row.display.total)} size="body.strong" />
                  </View>
                  {row.state === "RETRY" && row.nextAttemptAt ? (
                    <Text style={[theme.type("caption"), { color: theme.color.status.warning.fg }]}>
                      Coba lagi setelah {formatWibTimestamp(row.nextAttemptAt)}
                    </Text>
                  ) : null}
                  {row.lastError ? (
                    <Text style={[theme.type("caption"), { color: theme.color.status.danger.fg }]}>
                      {row.lastError}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            );
          })
        )}

        <SectionHeader
          right={
            <TextLink
              label={refreshing ? "Memuat…" : "Muat ulang"}
              onPress={() => void refresh()}
            />
          }
        >
          Pesanan server
        </SectionHeader>
        {loadingOrders ? (
          <Skeleton lines={5} height={56} label="Memuat pesanan tersimpan…" />
        ) : serverOrders.length === 0 ? (
          <EmptyState
            title="Belum ada pesanan tersimpan"
            body="Muat ulang saat online untuk menyimpan daftar pesanan di perangkat."
          />
        ) : (
          serverOrders.map((order) => (
            <Pressable
              key={order.id}
              accessibilityRole="button"
              accessibilityLabel={`Buka pesanan ${order.orderNumber ?? ""}`}
              onPress={() => router.push(`/pesanan/${order.id}`)}
            >
              <View
                style={{
                  paddingVertical: theme.spacing[12],
                  borderBottomWidth: 1,
                  borderBottomColor: theme.color.border.subtle,
                  gap: theme.spacing[4],
                }}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Text style={[theme.type("body.strong"), { color: theme.color.text.primary }]}>
                    {order.orderNumber ?? "Tanpa nomor"}
                  </Text>
                  <Money value={BigInt(order.total)} size="body.strong" />
                </View>
                <Text style={[theme.type("caption"), { color: theme.color.text.muted }]}>
                  {order.customerName ?? "Pelanggan umum"}
                  {order.vehiclePlate ? ` · ${order.vehiclePlate}` : ""}
                </Text>
                <StatusPill
                  label={ORDER_STATUS_LABELS[order.status]}
                  tone={ORDER_STATUS_TONES[order.status]}
                  compact
                />
              </View>
            </Pressable>
          ))
        )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
