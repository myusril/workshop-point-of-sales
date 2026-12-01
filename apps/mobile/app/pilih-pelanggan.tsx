import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth } from "@/src/providers/AuthProvider";
import { getRuntime } from "@/src/providers/runtime";
import { useSale } from "@/src/providers/SaleProvider";
import { useSync } from "@/src/providers/SyncProvider";
import { Notice } from "@/src/components/forms";
import { Button, TextLink } from "@/src/components/ui";
import { listCustomers, type CachedCustomer } from "@/src/db/repository";
import {
  EmptyState,
  ErrorState,
  FrameHeader,
  RecordRow,
  Screen,
  Skeleton,
} from "@/src/ui";
import { useTheme } from "@/src/theme/ThemeProvider";

/**
 * Customer picker (Meja v6). Payloads carry only the masked phone; the full
 * number stays on the single-record edit read and never reaches this list.
 */
export default function PilihPelangganScreen() {
  const theme = useTheme();
  const router = useRouter();
  const runtime = getRuntime();
  const { activeOutletId, outletUnavailable } = useAuth();
  const { customer, setCustomer } = useSale();
  const { online } = useSync();
  const [query, setQuery] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [rows, setRows] = useState<CachedCustomer[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    const outletId = activeOutletId;
    if (!outletId || outletUnavailable) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRows([]);
      setLoadError(null);
      setLoaded(true);
      return;
    }
    let cancelled = false;
    void listCustomers(runtime.db, outletId, query)
      .then((items) => {
        if (cancelled) return;
        setRows(items);
        setLoadError(null);
      })
      .catch(() => {
        if (cancelled) return;
        setRows([]);
        setLoadError("Daftar pelanggan tidak dapat dibaca dari perangkat.");
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [activeOutletId, outletUnavailable, query, reloadToken, runtime]);

  const unavailable = outletUnavailable || !activeOutletId;

  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={{ flex: 1, backgroundColor: theme.color.surface.canvas }}
    >
      <FrameHeader title="Pilih pelanggan" onBack={() => router.back()} />
      <Screen edges={[]} style={{ paddingBottom: theme.spacing[24] }}>
        {unavailable ? (
          <>
            <Notice
              tone="warning"
              title="Outlet aktif tidak tersedia"
              message="Daftar pelanggan tidak dimuat. Pilih outlet aktif untuk melanjutkan."
            />
            <TextLink label="Pilih outlet di Lainnya" onPress={() => router.push("/lainnya")} />
          </>
        ) : (
          <>
        <TextInput
          accessibilityLabel="Cari pelanggan"
          placeholder="Cari nama pelanggan"
          placeholderTextColor={theme.color.text.muted}
          value={query}
          onChangeText={setQuery}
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
        <TextLink
          label="Gunakan pelanggan umum"
          onPress={() => {
            setCustomer(null);
            router.back();
          }}
        />
        {!online ? (
          <Notice
            tone="neutral"
            message="Mencari dari data tersimpan di perangkat. Data terbaru memerlukan koneksi."
          />
        ) : null}
        {!loaded ? (
          <Skeleton lines={4} height={theme.size.rowMobile} label="Memuat pelanggan…" />
        ) : loadError ? (
          <ErrorState
            body={loadError}
            action={
              <Button
                label="Coba lagi"
                variant="secondary"
                onPress={() => {
                  setLoaded(false);
                  setReloadToken((value) => value + 1);
                }}
              />
            }
          />
        ) : rows.length === 0 ? (
          query.trim().length > 0 ? (
            <EmptyState
              title="Tidak ditemukan"
              body={`Tidak ada pelanggan yang cocok dengan "${query.trim()}". Coba kata lain.`}
              action={
                <Button
                  label="Hapus pencarian"
                  variant="secondary"
                  onPress={() => setQuery("")}
                />
              }
            />
          ) : (
            <EmptyState
              title="Belum ada pelanggan"
              body={
                online
                  ? "Belum ada pelanggan tersimpan. Pelanggan baru didaftarkan lewat aplikasi web."
                  : "Data pelanggan dimuat saat online."
              }
            />
          )
        ) : (
          <View>
            {rows.map((item) => (
              <RecordRow
                key={item.id}
                title={item.name}
                subtitle={`${item.phoneMasked} · ${item.vehicleCount} kendaraan`}
                accessibilityLabel={`Pilih ${item.name}, ${item.phoneMasked}`}
                selected={customer?.id === item.id}
                onPress={() => {
                  setCustomer({ id: item.id, name: item.name });
                  router.back();
                }}
              />
            ))}
          </View>
        )}
          </>
        )}
      </Screen>
    </SafeAreaView>
  );
}
