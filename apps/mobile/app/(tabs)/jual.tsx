import { formatIdr } from "@workshop-pos/core";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useEffect, useRef, useState } from "react";
import { ScrollView, Text, TextInput, View, useWindowDimensions } from "react-native";

import { SyncChip, OfflineBanner } from "@/src/components/chrome";
import { CartContext, CartLineRow, CartPanel, CartTotals } from "@/src/components/cart";
import { Segmented } from "@/src/components/forms";
import { Button, TextLink } from "@/src/components/ui";
import { listCatalog, type CachedCatalogItem } from "@/src/db/repository";
import { STAFF_ROLE_LABELS } from "@/src/domain/order-labels";
import { useAuth } from "@/src/providers/AuthProvider";
import { getRuntime } from "@/src/providers/runtime";
import { useSale } from "@/src/providers/SaleProvider";
import { useSync } from "@/src/providers/SyncProvider";
import { useTheme } from "@/src/theme/ThemeProvider";
import {
  CartBar,
  ErrorState,
  FrameHeader,
  EmptyState,
  ProductTile,
  Screen,
  SectionHeader,
  Sheet,
  Skeleton,
  type ProductTileModel,
} from "@/src/ui";
import { formatWibTimestamp } from "@/src/format";

/**
 * Jual (Meja v6): the product grid is the shelf, the cart is one tap away, and
 * the total is the strongest number. Phone and compact tablet (<768) use a cart
 * bar + sheet; >=768 adds the 340 dp right cart panel. Money, tax, idempotency,
 * and the outbox are untouched — this screen only composes the existing state.
 */

type Segment = "PRODUCT" | "SERVICE";

const SEGMENTS = [
  { value: "PRODUCT" as const, label: "Spare part" },
  { value: "SERVICE" as const, label: "Jasa" },
];

export default function JualScreen() {
  const theme = useTheme();
  const router = useRouter();
  const runtime = getRuntime();
  const { width } = useWindowDimensions();
  const { session, activeOutletId, outletUnavailable } = useAuth();
  const {
    online,
    conflicts,
    failed,
    pendingTotal,
    foreignPending,
    preservedPending,
    syncing,
    cacheAt,
    cacheFresh,
    cacheLoading,
    cacheError,
    refreshCache,
  } = useSync();
  const {
    cart,
    outletName,
    settings,
    customer,
    vehicle,
    pricing,
    pricingError,
    productSubtotal,
    serviceSubtotal,
    discountBlocked,
    discountBlockReason,
    addItem,
    setQuantity,
    removeLine,
    restoreLine,
  } = useSale();
  const [segment, setSegment] = useState<Segment>("PRODUCT");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<CachedCatalogItem[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [refreshingCatalog, setRefreshingCatalog] = useState(false);
  const [itemsCacheAt, setItemsCacheAt] = useState<string | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [announcement, setAnnouncement] = useState<string | null>(null);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const pendingAdd = useRef<string | null>(null);
  const [undoLine, setUndoLine] = useState<{
    line: (typeof cart.lines)[number];
    index: number;
  } | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const outletId = activeOutletId;
  const isTablet = width >= 768;
  const columns = width >= 1200 ? 3 : 2;

  useEffect(() => {
    if (session?.user.role === "MECHANIC") {
      router.replace("/pesanan");
    }
  }, [router, session?.user.role]);

  useEffect(() => {
    if (!outletId) return;
    let cancelled = false;
    const handle = setTimeout(() => {
      void listCatalog(runtime.db, outletId, { query, itemType: segment })
        .then((rows) => {
          if (cancelled) return;
          setItems(rows);
          setItemsCacheAt(cacheAt);
          setCatalogError(null);
        })
        .catch(() => {
          if (cancelled) return;
          setItems([]);
          setCatalogError("Katalog tidak dapat dibaca dari perangkat.");
        })
        .finally(() => {
          if (!cancelled) setCatalogLoading(false);
        });
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [cacheAt, outletId, query, reloadToken, runtime, segment]);

  useEffect(() => {
    return () => {
      clearTimeout(timer.current ?? undefined);
      clearTimeout(undoTimer.current ?? undefined);
    };
  }, []);

  useEffect(() => {
    if (cart.lines.length === 0) {
      pendingAdd.current = null;
      // A checkout or the last removal empties the cart; the previous
      // add-to-cart live-region copy must not outlive the cart it described.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAnnouncement(null);
    }
  }, [cart.lines.length]);

  useEffect(() => {
    const name = pendingAdd.current;
    if (!name) return;
    if (!pricing) {
      if (pricingError) pendingAdd.current = null;
      return;
    }
    pendingAdd.current = null;
    // The announcement must quote the same taxed total the cart bar renders,
    // never an untaxed item price added to an already-taxed total.
    setAnnouncement(`${name} ditambahkan. Total ${formatIdr(pricing.total)}.`);
  }, [pricing, pricingError]);

  function requestCatalogRefresh() {
    if (refreshingCatalog) return;
    setRefreshingCatalog(true);
    void refreshCache()
      .catch(() => undefined)
      .finally(() => setRefreshingCatalog(false));
  }

  const total = pricing?.total ?? null;
  const lineCount = cart.lines.reduce((sum, line) => sum + line.quantity, 0);
  const catalogBusy =
    catalogLoading ||
    (items.length === 0 &&
      (refreshingCatalog ||
        (online &&
          (cacheLoading ||
            (cacheAt === null && cacheError === null) ||
            itemsCacheAt !== cacheAt))));
  const cacheRecovery = items.length === 0 && !query && online && cacheError !== null;
  const queueCount = outletUnavailable ? preservedPending : pendingTotal + foreignPending;

  function handleAdd(item: CachedCatalogItem) {
    addItem(item);
    pendingAdd.current = item.name;
    setHighlighted(item.id);
    clearTimeout(timer.current ?? undefined);
    timer.current = setTimeout(() => setHighlighted(null), 600);
  }

  function handleRemove(lineKey: string, description: string) {
    const index = cart.lines.findIndex((entry) => entry.lineKey === lineKey);
    const line = cart.lines[index];
    removeLine(lineKey);
    if (!line) return;
    setUndoLine({ line, index });
    clearTimeout(undoTimer.current ?? undefined);
    undoTimer.current = setTimeout(() => setUndoLine(null), 5_000);
    setAnnouncement(`${description} dihapus dari keranjang.`);
  }

  function handleUndo() {
    if (!undoLine) return;
    restoreLine(undoLine.line, undoLine.index);
    setAnnouncement(`${undoLine.line.description} dikembalikan ke keranjang.`);
    setUndoLine(null);
  }

  function goPay() {
    setSheetOpen(false);
    router.push("/jual/bayar");
  }

  const cartLines = [...cart.lines].reverse().map((line) => {
    const pricedIndex = cart.lines.findIndex((entry) => entry.lineKey === line.lineKey);
    return (
      <CartLineRow
        key={line.lineKey}
        line={line}
        pricedTotal={pricing?.lines[pricedIndex]?.lineTotal ?? line.unitPrice * BigInt(line.quantity)}
        onDecrease={() => setQuantity(line.lineKey, line.quantity - 1)}
        onIncrease={() => setQuantity(line.lineKey, line.quantity + 1)}
        onRemove={() => handleRemove(line.lineKey, line.description)}
      />
    );
  });

  const totals = (
    <CartTotals
      productSubtotal={productSubtotal}
      serviceSubtotal={serviceSubtotal}
      pricing={pricing}
      settings={settings}
      pricingError={pricingError}
      discountBlocked={discountBlocked}
      discountBlockReason={discountBlockReason}
    />
  );

  const context = (
    <CartContext
      customer={customer}
      vehicle={vehicle}
      onCustomers={() => router.push("/pilih-pelanggan")}
      onVehicles={() => router.push("/pilih-kendaraan")}
    />
  );

  const catalog = (
    <>
      {announcement ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[theme.type("caption.sm"), { color: theme.color.text.secondary }]}
        >
          {announcement}
        </Text>
      ) : null}
      {context}
      <TextInput
        accessibilityLabel="Cari spare part atau jasa"
        placeholder="Cari spare part atau jasa"
        placeholderTextColor={theme.color.text.muted}
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
        style={[
          theme.type("body.lg"),
          {
            minHeight: theme.size.targetMobile,
            borderRadius: theme.radius.sm,
            borderWidth: 1,
            borderColor: theme.color.border.strong,
            backgroundColor: theme.color.surface.sheet,
            paddingHorizontal: theme.spacing[12],
            color: theme.color.text.primary,
          },
        ]}
      />
      <Segmented options={SEGMENTS} value={segment} onChange={setSegment} />
      <SectionHeader
        right={
          <Text style={[theme.type("caption.sm"), { color: theme.color.text.muted }]}>
            {online && cacheFresh && cacheAt
              ? `Stok server · ${formatWibTimestamp(cacheAt)}`
              : cacheAt
                ? `Stok sementara · ${formatWibTimestamp(cacheAt)}`
                : "Stok sementara"}
          </Text>
        }
      >
        {segment === "PRODUCT" ? "Spare part" : "Jasa"}
      </SectionHeader>
      {catalogError ? (
        <ErrorState
          body={catalogError}
          action={
            <Button
              label="Coba lagi"
              variant="secondary"
              onPress={() => {
                setCatalogLoading(true);
                setReloadToken((value) => value + 1);
              }}
            />
          }
        />
      ) : catalogBusy ? (
        <View style={{ gap: theme.spacing[8] }}>
          <Skeleton lines={1} height={118} label="Memuat katalog…" />
          <Skeleton lines={2} height={118} />
        </View>
      ) : cacheRecovery ? (
        <ErrorState
          body={cacheError ?? "Katalog tidak dapat dimuat."}
          action={
            <Button label="Muat ulang katalog" variant="secondary" onPress={requestCatalogRefresh} />
          }
        />
      ) : items.length === 0 ? (
        <EmptyState
          title={query ? "Tidak ditemukan" : "Belum ada data"}
          body={
            query
              ? "Coba kata kunci lain atau periksa ejaan."
              : online
                ? "Katalog belum tersedia di perangkat. Muat ulang untuk mengambil data terbaru."
                : "Muat ulang data saat online agar katalog tersedia di perangkat."
          }
          action={
            query ? (
              <Button label="Hapus pencarian" variant="secondary" onPress={() => setQuery("")} />
            ) : online ? (
              <Button label="Muat ulang" variant="secondary" onPress={requestCatalogRefresh} />
            ) : null
          }
        />
      ) : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing[8] }}>
          {items.map((item) => {
            const zeroStock =
              item.itemType === "PRODUCT" &&
              item.stockOnHand !== null &&
              item.stockOnHand <= 0 &&
              online &&
              cacheFresh;
            const model: ProductTileModel = {
              id: item.id,
              name: item.name,
              code: item.code ?? null,
              meta:
                item.itemType === "PRODUCT"
                  ? item.stockOnHand === null
                    ? `${online && cacheFresh ? "Stok" : "Stok sementara"} —`
                    : `${online && cacheFresh ? "Stok" : "Stok sementara"} ${item.stockOnHand}`
                  : `${item.durationMinutes ?? 0} menit`,
              price: BigInt(item.price),
              disabled: !item.isActive || zeroStock,
              disabledReason: !item.isActive ? "Tidak aktif" : zeroStock ? "Stok habis" : undefined,
            };
            return (
              <View
                key={item.id}
                style={{
                  flexBasis: columns === 3 ? "31%" : "48%",
                  flexGrow: 1,
                  minWidth: 0,
                }}
              >
                <ProductTile
                  item={model}
                  onAdd={() => handleAdd(item)}
                  highlighted={highlighted === item.id}
                />
              </View>
            );
          })}
        </View>
      )}
      {undoLine ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing[8] }}>
          <Text style={[theme.type("caption.sm"), { color: theme.color.text.secondary }]}>
            {undoLine.line.description} dihapus.
          </Text>
          <TextLink label="Urungkan" onPress={handleUndo} />
        </View>
      ) : null}
    </>
  );

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: theme.color.surface.canvas }}>
      <FrameHeader
        title={outletUnavailable ? "Outlet tidak tersedia" : outletName}
        subtitle={
          session
            ? `${STAFF_ROLE_LABELS[session.user.role] ?? session.user.role}: ${session.user.name}`
            : null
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
      {!online && !outletUnavailable ? <OfflineBanner queued={queueCount} /> : null}

      {outletUnavailable ? (
        <Screen edges={[]}>
          <ErrorState
            title="Outlet aktif tidak tersedia"
            body="Transaksi baru tidak dapat dimulai sampai Anda memilih outlet aktif. Antrean transaksi yang belum tersinkron tetap tersimpan di perangkat."
          />
          <TextLink label="Pilih outlet di Lainnya" onPress={() => router.push("/lainnya")} />
        </Screen>
      ) : isTablet ? (
        <View style={{ flex: 1, flexDirection: "row", minHeight: 0 }}>
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{
              padding: theme.spacing[16],
              gap: theme.spacing[12],
              paddingBottom: theme.spacing[32],
            }}
            keyboardShouldPersistTaps="handled"
          >
            {catalog}
          </ScrollView>
          <CartPanel
            count={lineCount}
            context={context}
            totals={totals}
            footer={
              <>
                <Button
                  label="Bayar"
                  onPress={goPay}
                  disabled={cart.lines.length === 0 || !pricing || Boolean(pricingError)}
                  accessibilityLabel="Bayar transaksi"
                />
                <Button
                  label="Lihat rincian"
                  variant="secondary"
                  onPress={() => router.push("/keranjang")}
                  disabled={cart.lines.length === 0}
                />
              </>
            }
          >
            {cart.lines.length === 0 ? (
              <EmptyState
                title="Keranjang masih kosong"
                body="Ketuk kartu spare part atau jasa untuk menambah baris."
              />
            ) : (
              cartLines
            )}
          </CartPanel>
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{
              padding: theme.spacing[16],
              gap: theme.spacing[12],
              paddingBottom: theme.spacing[32],
            }}
            keyboardShouldPersistTaps="handled"
          >
            {catalog}
          </ScrollView>
          {cart.lines.length > 0 ? (
            <CartBar itemCount={lineCount} total={total} onPress={() => setSheetOpen(true)} />
          ) : null}
          <Sheet
            visible={sheetOpen}
            onClose={() => setSheetOpen(false)}
            title="Keranjang"
            testID="cart-sheet"
            footer={
              <View style={{ gap: theme.spacing[8] }}>
                <Button
                  label="Lanjut bayar"
                  onPress={goPay}
                  disabled={!pricing || Boolean(pricingError)}
                />
                <Button
                  label="Lihat rincian"
                  variant="secondary"
                  onPress={() => {
                    setSheetOpen(false);
                    router.push("/keranjang");
                  }}
                />
              </View>
            }
          >
            {context}
            {cart.lines.length === 0 ? (
              <EmptyState title="Keranjang kosong" body="Tambah spare part atau jasa dari katalog." />
            ) : (
              cartLines
            )}
            {totals}
          </Sheet>
        </View>
      )}
    </SafeAreaView>
  );
}
