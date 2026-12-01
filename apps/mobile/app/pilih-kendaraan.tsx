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
import { listVehicles, type CachedVehicle } from "@/src/db/repository";
import {
  EmptyState,
  ErrorState,
  FrameHeader,
  Plate,
  RecordRow,
  Screen,
  Skeleton,
} from "@/src/ui";
import { useTheme } from "@/src/theme/ThemeProvider";

/**
 * Vehicle picker (Meja v6). Choosing a vehicle also selects its owner, because
 * the sale's customer line must match the vehicle record; "Tanpa kendaraan"
 * only clears the vehicle and leaves the current customer untouched.
 */
export default function PilihKendaraanScreen() {
  const theme = useTheme();
  const router = useRouter();
  const runtime = getRuntime();
  const { activeOutletId, outletUnavailable } = useAuth();
  const { vehicle, setVehicle, setCustomer } = useSale();
  const { online } = useSync();
  const [query, setQuery] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [rows, setRows] = useState<CachedVehicle[]>([]);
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
    void listVehicles(runtime.db, outletId, query)
      .then((items) => {
        if (cancelled) return;
        setRows(items);
        setLoadError(null);
      })
      .catch(() => {
        if (cancelled) return;
        setRows([]);
        setLoadError("Daftar kendaraan tidak dapat dibaca dari perangkat.");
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
      <FrameHeader title="Pilih kendaraan" onBack={() => router.back()} />
      <Screen edges={[]} style={{ paddingBottom: theme.spacing[24] }}>
        {unavailable ? (
          <>
            <Notice
              tone="warning"
              title="Outlet aktif tidak tersedia"
              message="Daftar kendaraan tidak dimuat. Pilih outlet aktif untuk melanjutkan."
            />
            <TextLink label="Pilih outlet di Lainnya" onPress={() => router.push("/lainnya")} />
          </>
        ) : (
          <>
        <TextInput
          accessibilityLabel="Cari nomor polisi atau model"
          placeholder="Cari nomor polisi atau model"
          placeholderTextColor={theme.color.text.muted}
          value={query}
          onChangeText={setQuery}
          autoCapitalize="characters"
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
          label="Tanpa kendaraan"
          onPress={() => {
            setVehicle(null);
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
          <Skeleton lines={4} height={theme.size.rowMobile} label="Memuat kendaraan…" />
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
              body={`Tidak ada kendaraan yang cocok dengan "${query.trim()}". Coba kata lain.`}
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
              title="Belum ada kendaraan"
              body={
                online
                  ? "Belum ada kendaraan tersimpan. Kendaraan baru didaftarkan lewat aplikasi web."
                  : "Data kendaraan dimuat saat online."
              }
            />
          )
        ) : (
          <View>
            {rows.map((item) => (
              <RecordRow
                key={item.id}
                title={<Plate value={item.plate} />}
                subtitle={`${item.brand} ${item.model} · ${item.customerName}`}
                accessibilityLabel={`Pilih ${item.plate}, ${item.brand} ${item.model}`}
                selected={vehicle?.id === item.id}
                onPress={() => {
                  setVehicle({
                    id: item.id,
                    plate: item.plate,
                    brand: item.brand,
                    model: item.model,
                  });
                  setCustomer({ id: item.customerId, name: item.customerName });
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
