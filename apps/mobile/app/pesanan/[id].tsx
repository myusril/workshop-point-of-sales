import { orderDetailSchema, orderListItemSchema, type OrderDetail, type OrderListItem } from "@workshop-pos/contracts";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { formatIdr } from "@workshop-pos/core";

import { useAuth } from "@/src/providers/AuthProvider";
import { getRuntime } from "@/src/providers/runtime";
import { useSync } from "@/src/providers/SyncProvider";
import { Button, Card } from "@/src/components/ui";
import { cacheOrderDetail, getCachedOrder } from "@/src/db/repository";
import { ORDER_STATUS_LABELS, ORDER_STATUS_TONES } from "@/src/domain/order-labels";
import { useTheme } from "@/src/theme/ThemeProvider";
import {
  DetailRow,
  EmptyState,
  ErrorState,
  FrameHeader,
  Money,
  Notice,
  Plate,
  Screen,
  SectionHeader,
  Skeleton,
  StatusPill,
} from "@/src/ui";

/**
 * Order detail (Meja v6): cached body first, one fresh attempt when online.
 * A failed refresh keeps the cached body and says it is stale; the tabular
 * money column shrinks instead of clipping a 12-digit total.
 */
export default function PesananDetailScreen() {
  const theme = useTheme();
  const router = useRouter();
  const runtime = getRuntime();
  const { session } = useAuth();
  const { online } = useSync();
  const params = useLocalSearchParams<{ id: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const [detail, setDetail] = useState<OrderDetail | null>(null);
  const [summary, setSummary] = useState<OrderListItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    (async () => {
      const cached = await getCachedOrder(runtime.db, id);
      if (cancelled) return;
      const parsedDetail = orderDetailSchema.safeParse(cached);
      if (parsedDetail.success) setDetail(parsedDetail.data);
      const parsedSummary = orderListItemSchema.safeParse(cached);
      if (parsedSummary.success) setSummary(parsedSummary.data);
      const hasCache = parsedDetail.success || parsedSummary.success;

      if (!online) return;
      setLoading(true);
      try {
        const fresh = await runtime.endpoints.orderDetail(id);
        if (cancelled) return;
        setDetail(fresh);
        setError(null);
        if (session?.activeOutletId) {
          await cacheOrderDetail(
            runtime.db,
            session.activeOutletId,
            id,
            fresh,
            new Date().toISOString(),
          );
        }
      } catch {
        if (!cancelled) {
          setError(
            hasCache
              ? "Detail terbaru tidak dapat dimuat. Menampilkan data tersimpan."
              : "Detail pesanan gagal dimuat. Periksa koneksi lalu coba lagi.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, online, runtime, session?.activeOutletId]);

  const reload = () => router.replace(`/pesanan/${id}`);

  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={{ flex: 1, backgroundColor: theme.color.surface.canvas }}
    >
      <FrameHeader
        title={detail?.orderNumber ?? summary?.orderNumber ?? "Pesanan"}
        subtitle={detail?.outletName ?? "Data tersimpan"}
        onBack={() => router.back()}
      />
      <Screen edges={[]} style={{ paddingBottom: theme.spacing[24] }}>
        {!online ? (
          <Notice
            tone="neutral"
            message="Anda offline. Detail ini berasal dari data yang terakhir dimuat."
          />
        ) : null}
        {error && (detail || summary) ? (
          <Notice
            tone="warning"
            message={error}
            action={<Button label="Muat ulang" variant="secondary" onPress={reload} />}
          />
        ) : null}

        {detail ? (
          <>
            <Card>
              <View style={{ alignItems: "flex-start" }}>
                <StatusPill
                  label={ORDER_STATUS_LABELS[detail.status]}
                  tone={ORDER_STATUS_TONES[detail.status]}
                />
              </View>
              <Text
                numberOfLines={2}
                style={[theme.type("body"), { color: theme.color.text.secondary }]}
              >
                {detail.customer?.name ?? "Pelanggan umum"}
              </Text>
              {detail.vehicle ? (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "baseline",
                    gap: theme.spacing[8],
                  }}
                >
                  <Plate value={detail.vehicle.plate} />
                  <Text
                    numberOfLines={1}
                    style={[
                      theme.type("caption"),
                      { color: theme.color.text.muted, flexShrink: 1 },
                    ]}
                  >
                    {detail.vehicle.brand} {detail.vehicle.model}
                  </Text>
                </View>
              ) : null}
              {detail.technician ? (
                <Text
                  numberOfLines={2}
                  style={[theme.type("caption"), { color: theme.color.text.muted }]}
                >
                  Mekanik: {detail.technician.name}
                </Text>
              ) : null}
              <View
                style={{
                  height: theme.border.width.hairline,
                  backgroundColor: theme.color.border.subtle,
                }}
              />
              <DetailRow label="Subtotal">
                <Money value={BigInt(detail.subtotal)} size="body" fit />
              </DetailRow>
              {BigInt(detail.discountTotal) > 0n ? (
                <DetailRow label="Diskon">
                  <Money
                    value={BigInt(detail.discountTotal)}
                    size="body"
                    color={theme.color.status.success.fg}
                    fit
                  />
                </DetailRow>
              ) : null}
              <DetailRow label={`PPN ${detail.taxRate}%`}>
                <Money value={BigInt(detail.taxTotal)} size="body" fit />
              </DetailRow>
              <DetailRow label="Total">
                <Money value={BigInt(detail.total)} size="body.strong" fit />
              </DetailRow>
              <DetailRow label="Dibayar">
                <Money value={BigInt(detail.paidTotal)} size="body" fit />
              </DetailRow>
              <DetailRow label="Sisa">
                <Money value={BigInt(detail.balanceDue)} size="body" fit />
              </DetailRow>
            </Card>

            <SectionHeader>Rincian</SectionHeader>
            {detail.lines.map((line) => (
              <Card key={line.id}>
                <Text style={[theme.type("caption"), { color: theme.color.text.muted }]}>
                  {line.lineType === "PRODUCT" ? "Spare part" : "Jasa"}
                </Text>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "baseline",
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
                    {line.description}
                  </Text>
                  <View style={{ flexShrink: 1, alignItems: "flex-end" }}>
                    <Money value={BigInt(line.lineTotal)} size="body.strong" fit />
                  </View>
                </View>
                <Text style={[theme.type("caption"), { color: theme.color.text.muted }]}>
                  {line.quantity} × {formatIdr(BigInt(line.unitPrice))}
                </Text>
              </Card>
            ))}

            <SectionHeader>Pembayaran</SectionHeader>
            {detail.payments.length === 0 ? (
              <EmptyState
                title="Belum ada pembayaran"
                body="Transaksi ini belum menerima pembayaran."
              />
            ) : (
              detail.payments.map((payment) => (
                <Card key={payment.id}>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "baseline",
                      justifyContent: "space-between",
                      gap: theme.spacing[8],
                    }}
                  >
                    <Text style={[theme.type("body.strong"), { color: theme.color.text.primary }]}>
                      {payment.method === "CASH"
                        ? "Tunai"
                        : payment.method === "TRANSFER"
                          ? "Transfer"
                          : "QRIS"}
                    </Text>
                    <View style={{ flexShrink: 1, alignItems: "flex-end" }}>
                      <Money value={BigInt(payment.amount)} size="body.strong" fit />
                    </View>
                  </View>
                  {payment.referenceNote ? (
                    <Text style={[theme.type("caption"), { color: theme.color.text.muted }]}>
                      Ref: {payment.referenceNote}
                    </Text>
                  ) : null}
                </Card>
              ))
            )}
          </>
        ) : summary ? (
          <Card>
            <Text style={[theme.type("title.sm"), { color: theme.color.text.primary }]}>
              {summary.orderNumber ?? "Pesanan"}
            </Text>
            <Text
              numberOfLines={2}
              style={[theme.type("body"), { color: theme.color.text.secondary }]}
            >
              {summary.customerName ?? "Pelanggan umum"}
            </Text>
            {summary.vehiclePlate ? (
              <Plate value={summary.vehiclePlate} size="caption" color={theme.color.text.muted} />
            ) : null}
            <DetailRow label="Total">
              <Money value={BigInt(summary.total)} size="body.strong" fit />
            </DetailRow>
            <DetailRow label="Dibayar">
              <Money value={BigInt(summary.paidTotal)} size="body" fit />
            </DetailRow>
            <Text style={[theme.type("caption"), { color: theme.color.text.muted }]}>
              Detail lengkap memerlukan koneksi. Data ringkas di atas berasal dari daftar terakhir.
            </Text>
          </Card>
        ) : loading ? (
          <Skeleton lines={6} height={theme.spacing[24]} label="Memuat detail pesanan…" />
        ) : error ? (
          <ErrorState
            body={error}
            action={<Button label="Muat ulang" variant="secondary" onPress={reload} />}
          />
        ) : (
          <EmptyState
            title="Detail belum tersedia"
            body="Buka pesanan ini saat online agar detailnya tersimpan untuk dibaca offline."
            action={
              online ? (
                <Button label="Muat ulang" variant="secondary" onPress={reload} />
              ) : null
            }
          />
        )}
      </Screen>
    </SafeAreaView>
  );
}
