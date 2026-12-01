import { formatIdr } from "@workshop-pos/core";
import { vehicleHistoryResponseSchema, type VehicleHistoryResponse } from "@workshop-pos/contracts";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth } from "@/src/providers/AuthProvider";
import { getRuntime } from "@/src/providers/runtime";
import { useSync } from "@/src/providers/SyncProvider";
import { Notice } from "@/src/components/forms";
import { Button, Card, TextLink } from "@/src/components/ui";
import { getVehicleHistory } from "@/src/db/repository";
import { ORDER_STATUS_LABELS, ORDER_STATUS_TONES } from "@/src/domain/order-labels";
import { formatWibTimestamp } from "@/src/format";
import { useTheme } from "@/src/theme/ThemeProvider";
import {
  EmptyState,
  ErrorState,
  FrameHeader,
  Money,
  Screen,
  SectionHeader,
  Skeleton,
  StatusPill,
  SummaryStrip,
  type SummaryItem,
} from "@/src/ui";

/**
 * Vehicle history (Meja v6): cached body first, one fresh attempt when online.
 * A failed refresh keeps the cached body and says it is stale; it never replaces
 * history with an invented empty list.
 */
export default function RiwayatKendaraanScreen() {
  const theme = useTheme();
  const router = useRouter();
  const runtime = getRuntime();
  const { activeOutletId, outletUnavailable } = useAuth();
  const { online } = useSync();
  const params = useLocalSearchParams<{ id: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const [history, setHistory] = useState<VehicleHistoryResponse | null>(null);
  const [cachedAt, setCachedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    const outletId = activeOutletId;
    if (!outletId) {
      // No scoped read is allowed; the explicit unavailable notice renders.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoading(false);
      setHistory(null);
      setCachedAt(null);
      setError(null);
      return;
    }
    // A new outlet/id must show its own loading state, never the previous
    // record's body.
    setLoading(true);
    setHistory(null);
    setCachedAt(null);
    setError(null);
    (async () => {
      const cached = await getVehicleHistory(runtime.db, id);
      if (cancelled) return;
      const parsed = vehicleHistoryResponseSchema.safeParse(cached?.payload);
      const hasCache = parsed.success;
      if (parsed.success) {
        setHistory(parsed.data);
        setCachedAt(cached?.cachedAt ?? null);
      }
      // Offline shows the cached body (or the honest empty state) right away.
      // Online without a cache keeps loading until the network attempt settles.
      if (!online) {
        setLoading(false);
        return;
      }
      if (hasCache) setLoading(false);
      try {
        await runtime.refresher.refreshHistory(outletId, id);
        const refreshed = await getVehicleHistory(runtime.db, id);
        if (cancelled) return;
        const freshParsed = vehicleHistoryResponseSchema.safeParse(refreshed?.payload);
        if (freshParsed.success) {
          setHistory(freshParsed.data);
          setCachedAt(refreshed?.cachedAt ?? null);
          setError(null);
        }
      } catch {
        if (!cancelled) {
          setError(
            hasCache
              ? "Riwayat terbaru tidak dapat dimuat. Menampilkan data tersimpan."
              : "Riwayat gagal dimuat. Periksa koneksi lalu coba lagi.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeOutletId, id, online, reloadToken, runtime]);

  const summary: SummaryItem[] = history
    ? [
        { key: "visits", label: "Kunjungan", value: String(history.totals.visits) },
        {
          key: "spent",
          label: "Total belanja",
          value: formatIdr(BigInt(history.totals.totalSpent)),
        },
        ...(BigInt(history.totals.outstanding) > 0n
          ? [
              {
                key: "outstanding",
                label: "Sisa tagihan",
                value: formatIdr(BigInt(history.totals.outstanding)),
                tone: "warning" as const,
              },
            ]
          : []),
      ]
    : [];

  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={{ flex: 1, backgroundColor: theme.color.surface.canvas }}
    >
      <FrameHeader
        title={history?.vehicle.normalizedPlate ?? "Riwayat kendaraan"}
        subtitle={cachedAt ? `Tersimpan ${formatWibTimestamp(cachedAt)}` : undefined}
        onBack={() => router.back()}
      />
      <Screen edges={[]} style={{ paddingBottom: theme.spacing[24] }}>
        {outletUnavailable ? (
          <Notice
            tone="warning"
            title="Outlet aktif tidak tersedia"
            message="Riwayat outlet sebelumnya tidak dimuat. Pilih outlet aktif untuk melanjutkan."
          />
        ) : !online ? (
          <Notice tone="neutral" message="Membaca riwayat tersimpan tanpa koneksi." />
        ) : null}
        {!outletUnavailable && error && !history ? (
          <ErrorState
            body={error}
            action={
              <Button
                label="Coba lagi"
                variant="secondary"
                onPress={() => {
                  setError(null);
                  setLoading(true);
                  setReloadToken((value) => value + 1);
                }}
              />
            }
          />
        ) : !outletUnavailable && error ? (
          <Notice tone="warning" message={error} />
        ) : null}

        {outletUnavailable ? (
          <TextLink label="Pilih outlet di Lainnya" onPress={() => router.push("/lainnya")} />
        ) : loading ? (
          <Skeleton lines={5} height={64} label="Memuat riwayat kendaraan…" />
        ) : error && !history ? null : history ? (
          <>
            <Card>
              <Text style={[theme.type("title.sm"), { color: theme.color.text.primary }]}>
                {history.vehicle.brand} {history.vehicle.model}
                {history.vehicle.year ? ` · ${history.vehicle.year}` : ""}
              </Text>
              <Text style={[theme.type("body"), { color: theme.color.text.secondary }]}>
                {history.vehicle.customerName}
              </Text>
            </Card>

            <SummaryStrip items={summary} label="Ringkasan kendaraan" />

            <SectionHeader>Riwayat servis</SectionHeader>
            {history.orders.length === 0 ? (
              <EmptyState title="Belum ada riwayat" body="Kendaraan ini belum memiliki pesanan." />
            ) : (
              history.orders.map((order) => (
                <Card key={order.id}>
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      gap: theme.spacing[8],
                    }}
                  >
                    <Text
                      numberOfLines={2}
                      style={[
                        theme.type("body.strong"),
                        { color: theme.color.text.primary, flexShrink: 1 },
                      ]}
                    >
                      {order.orderNumber ?? order.kind}
                    </Text>
                    <Money value={BigInt(order.total)} size="body.strong" />
                  </View>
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
                        theme.type("caption.sm"),
                        { color: theme.color.text.muted, flexShrink: 1 },
                      ]}
                    >
                      {formatWibTimestamp(order.paidAt ?? order.createdAt)}
                      {order.odometer !== null ? ` · ${order.odometer} km` : ""}
                    </Text>
                    <StatusPill
                      label={ORDER_STATUS_LABELS[order.status]}
                      tone={ORDER_STATUS_TONES[order.status]}
                      compact
                    />
                  </View>
                  {order.lines.map((line, index) => (
                    <Text
                      key={`${order.id}-${index}`}
                      style={[theme.type("caption.sm"), { color: theme.color.text.secondary }]}
                    >
                      {line.quantity}× {line.description}
                    </Text>
                  ))}
                </Card>
              ))
            )}
          </>
        ) : (
          <EmptyState
            title="Riwayat belum tersimpan"
            body="Data kendaraan ini belum tersimpan di perangkat. Buka saat online untuk memuatnya."
          />
        )}
      </Screen>
    </SafeAreaView>
  );
}
