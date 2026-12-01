import { businessDateOf, formatIdr, todayBusinessDate } from "@workshop-pos/core";
import { orderListItemSchema, type OrderListItem } from "@workshop-pos/contracts";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  BarChart3,
  Car,
  Printer,
  ScrollText,
  Settings,
  Store,
  UserCog,
  Users,
} from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { RefreshControl, Text, View, useWindowDimensions } from "react-native";

import { useAuth } from "@/src/providers/AuthProvider";
import { getRuntime } from "@/src/providers/runtime";
import { useSync } from "@/src/providers/SyncProvider";
import { SyncChip } from "@/src/components/chrome";
import { Button } from "@/src/components/ui";
import { STAFF_ROLE_LABELS } from "@/src/domain/order-labels";
import { listCachedOrders, listCatalog, type CachedCatalogItem } from "@/src/db/repository";
import { useTheme } from "@/src/theme/ThemeProvider";
import {
  ActionRow,
  EmptyState,
  FrameHeader,
  MenuTile,
  Screen,
  SectionHeader,
  Skeleton,
  SummaryStrip,
  ErrorState,
  type SummaryItem,
} from "@/src/ui";

/**
 * Beranda (Meja v6): today's numbers, what needs action, and the destinations
 * that do not fit in five tabs. Finance is role-scoped; a Mechanic sees the
 * queue and stock work, never a sales figure. Values come from the device cache
 * and are labelled as such, never presented as a fresh server total.
 */
export default function BerandaScreen() {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const router = useRouter();
  const runtime = getRuntime();
  const { session, activeOutletId, outletUnavailable } = useAuth();
  const {
    online,
    syncing,
    queue,
    pendingTotal,
    foreignPending,
    preservedPending,
    conflicts,
    failed,
    cacheAt,
    refreshCache,
  } = useSync();
  const [orders, setOrders] = useState<OrderListItem[]>([]);
  const [lowStock, setLowStock] = useState<CachedCatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!activeOutletId) {
      setOrders([]);
      setLowStock([]);
      setLoading(false);
      return;
    }
    setSummaryError(null);
    try {
      const [rows, products] = await Promise.all([
        listCachedOrders(runtime.db, activeOutletId),
        listCatalog(runtime.db, activeOutletId, { query: "", itemType: "PRODUCT" }),
      ]);
      const parsed: OrderListItem[] = [];
      for (const row of rows) {
        const result = orderListItemSchema.safeParse(row);
        if (result.success) parsed.push(result.data);
      }
      setOrders(parsed);
      setLowStock(products.filter((product) => product.isLowStock));
    } catch {
      setSummaryError("Ringkasan gagal dibaca dari perangkat. Coba lagi.");
    } finally {
      setLoading(false);
    }
  }, [activeOutletId, runtime]);

  useEffect(() => {
    // Cached orders and stock are SQLite reads; the first read sets state once.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load, cacheAt]);

  async function refresh() {
    if (!online) {
      await load();
      return;
    }
    setRefreshing(true);
    try {
      await refreshCache();
      await load();
    } catch {
      setSummaryError("Ringkasan gagal diperbarui. Data tersimpan tetap ditampilkan.");
    } finally {
      setRefreshing(false);
    }
  }

  const role = session?.user.role ?? "CASHIER";
  const showFinance = role !== "MECHANIC";
  const today = todayBusinessDate();
  const paidToday = orders.filter(
    (order) => order.status === "PAID" && businessDateOf(order.createdAt) === today,
  );
  const localToday = outletUnavailable
    ? []
    : queue.filter(
        (row) =>
          row.outletId === activeOutletId &&
          row.state !== "APPLIED" &&
          row.state !== "VOIDED" &&
          businessDateOf(row.deviceRecordedAt) === today,
      );
  const sales =
    paidToday.reduce((sum, order) => sum + BigInt(order.paidTotal), 0n) +
    localToday.reduce((sum, row) => sum + BigInt(row.display.total), 0n);
  const transactionCount = paidToday.length + localToday.length;
  const average = transactionCount > 0 ? sales / BigInt(transactionCount) : 0n;
  const queueCount = outletUnavailable
    ? preservedPending
    : pendingTotal + foreignPending;
  const syncCount = Math.max(0, queueCount - conflicts);
  // The KPI must count the rows this section actually renders: a conflict row,
  // a pending-sync row, and a low-stock row. It must never read 0 above a row.
  const hasConflicts = conflicts > 0;
  const hasPendingSync = syncCount > 0;
  const hasLowStock = lowStock.length > 0;
  const actionCount =
    (hasConflicts ? 1 : 0) + (hasPendingSync ? 1 : 0) + (hasLowStock ? 1 : 0);

  const summary: SummaryItem[] = summaryError
    ? [
        { key: "sales", label: "Penjualan", value: null },
        { key: "orders", label: "Transaksi", value: null },
        { key: "average", label: "Rata-rata", value: null },
        { key: "actions", label: "Perlu tindakan", value: String(actionCount) },
      ]
    : [
        { key: "sales", label: "Penjualan", value: formatIdr(sales), hint: "Hari ini · perkiraan" },
        { key: "orders", label: "Transaksi", value: String(transactionCount) },
        { key: "average", label: "Rata-rata", value: formatIdr(average) },
        {
          key: "actions",
          label: "Perlu tindakan",
          value: String(actionCount),
          tone: actionCount > 0 ? "warning" : "default",
        },
      ];

  const menus = [
    {
      key: "customers",
      label: "Pelanggan",
      icon: Users,
      hint: "Cari dan tambah pelanggan",
      onPress: () => router.push("/pelanggan"),
      visible: true,
    },
    {
      key: "vehicles",
      label: "Kendaraan",
      icon: Car,
      hint: "Plat dan riwayat servis",
      onPress: () => router.push("/kendaraan"),
      visible: true,
    },
    {
      key: "reports",
      label: "Laporan",
      icon: BarChart3,
      hint: "Tersedia di back-office web",
      onPress: () => undefined,
      visible: true,
      disabled: true,
    },
    {
      key: "audit",
      label: "Log audit",
      icon: ScrollText,
      hint: "Tersedia di back-office web",
      onPress: () => undefined,
      visible: role === "OWNER",
      disabled: true,
    },
    {
      key: "users",
      label: "Pengguna",
      icon: UserCog,
      hint: "Tersedia di back-office web",
      onPress: () => undefined,
      visible: role === "OWNER",
      disabled: true,
    },
    {
      key: "outlet",
      label: "Outlet",
      icon: Store,
      hint: "Outlet aktif dan antrean",
      onPress: () => router.push("/lainnya"),
      visible: true,
    },
    {
      key: "settings",
      label: "Pengaturan",
      icon: Settings,
      hint: "Tersedia di back-office web",
      onPress: () => undefined,
      visible: role === "OWNER",
      disabled: true,
    },
    {
      key: "sync",
      label: "Printer & sinkron",
      icon: Printer,
      hint: "Antrean dan status perangkat",
      onPress: () => router.push("/sinkron"),
      visible: true,
    },
  ].filter((menu) => menu.visible);

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: theme.color.surface.canvas }}>
      <FrameHeader
        title={
          outletUnavailable
            ? "Outlet tidak tersedia"
            : (session?.outlets.find((outlet) => outlet.id === activeOutletId)?.name ??
              "Beranda")
        }
        subtitle={
          session
            ? `${STAFF_ROLE_LABELS[session.user.role] ?? session.user.role} · ${session.user.name}`
            : "Ringkasan hari ini"
        }
        right={
          <SyncChip
            online={online}
            syncing={syncing}
            queued={queueCount}
            conflicts={conflicts}
            failed={failed}
            onPress={() => router.push("/sinkron")}
            onFrame
          />
        }
      />
      <Screen
        scroll
        padded
        edges={[]}
        style={{ paddingTop: theme.spacing[16] }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refresh()}
            tintColor={theme.color.accent.teal}
          />
        }
      >
        {outletUnavailable ? (
          <ErrorState
            title="Outlet aktif tidak tersedia"
            body="Ringkasan tidak ditampilkan tanpa outlet aktif. Pilih outlet di Lainnya; antrean yang tersimpan tetap aman."
          />
        ) : (
          <>
            <SectionHeader
              right={
                <Text style={[theme.type("caption.sm"), { color: theme.color.text.muted }]}>
                  {cacheAt ? "Cache perangkat" : "Memuat…"}
                </Text>
              }
            >
              Ringkasan hari ini
            </SectionHeader>
            {loading ? <Skeleton lines={2} height={64} label="Memuat ringkasan…" /> : null}
            {!loading && showFinance ? (
              <>
                <SummaryStrip items={summary} label="Ringkasan hari ini" />
                <Text style={[theme.type("caption.sm"), { color: theme.color.text.muted }]}>
                  Angka dari cache perangkat (maksimal 50 pesanan terbaru) ditambah antrean lokal
                  hari ini. Laporan final ada di back-office web.
                </Text>
              </>
            ) : null}
            {!loading && !showFinance ? (
              <Text style={[theme.type("body"), { color: theme.color.text.secondary }]}>
                Ringkasan penjualan hanya untuk peran dengan akses laporan. Antrean dan stok tetap
                dapat dilihat sesuai peran Anda.
              </Text>
            ) : null}
            {summaryError ? (
              <ErrorState
                body={summaryError}
                action={
                  <Button
                    label="Coba lagi"
                    variant="secondary"
                    onPress={() => {
                      setLoading(true);
                      void load();
                    }}
                  />
                }
              />
            ) : null}

            <SectionHeader>Perlu tindakan</SectionHeader>
            {hasConflicts ? (
              <ActionRow
                title="Transaksi perlu tinjauan"
                body={`${conflicts} transaksi bentrok dengan stok server.`}
                statusLabel="Tinjau"
                tone="needsReview"
                onPress={() => router.push("/sinkron")}
              />
            ) : null}
            {hasPendingSync ? (
              <ActionRow
                title="Menunggu sinkron"
                body={`${syncCount} transaksi tersimpan di perangkat.`}
                statusLabel="Sinkron"
                tone="pendingSync"
                onPress={() => router.push("/sinkron")}
              />
            ) : null}
            {hasLowStock ? (
              <ActionRow
                title="Stok menipis"
                body={`${lowStock.length} produk di bawah batas minimum.`}
                statusLabel="Tinjau"
                tone="completed"
                onPress={() => router.push("/stok")}
              />
            ) : null}
            {!loading && actionCount === 0 ? (
              <EmptyState
                title="Tidak ada tindakan"
                body="Tidak ada antrean, konflik, atau stok menipis saat ini."
              />
            ) : null}

            {width < 600 ? (
              <>
                <SectionHeader>Menu</SectionHeader>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing[8] }}>
                  {menus.map((menu) => (
                    <MenuTile
                      key={menu.key}
                      icon={menu.icon}
                      label={menu.label}
                      hint={menu.hint}
                      onPress={menu.onPress}
                      disabled={"disabled" in menu && menu.disabled}
                    />
                  ))}
                </View>
              </>
            ) : null}
          </>
        )}
      </Screen>
    </SafeAreaView>
  );
}
