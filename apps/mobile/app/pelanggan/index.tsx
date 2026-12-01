import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth } from "@/src/providers/AuthProvider";
import { getRuntime } from "@/src/providers/runtime";
import { useSync } from "@/src/providers/SyncProvider";
import { Button, TextLink } from "@/src/components/ui";
import { listCustomers, type CachedCustomer } from "@/src/db/repository";
import { useTheme } from "@/src/theme/ThemeProvider";
import { EmptyState, ErrorState, FrameHeader, Notice, Screen, Skeleton } from "@/src/ui";

/**
 * Customer index (Meja v6): one outlet-scoped cached read, one search field,
 * and rows that carry the masked phone only. Opening or editing a customer
 * still belongs to the back-office record; this list never holds the full
 * number, and a failed read is named instead of shown as an empty cache.
 */
export default function PelangganScreen() {
  const theme = useTheme();
  const router = useRouter();
  const runtime = getRuntime();
  const { activeOutletId, outletUnavailable } = useAuth();
  const { online } = useSync();
  const [query, setQuery] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [rows, setRows] = useState<CachedCustomer[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    const outletId = activeOutletId;
    if (!outletId || outletUnavailable) {
      // No scoped read is allowed; the explicit unavailable notice renders.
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

  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={{ flex: 1, backgroundColor: theme.color.surface.canvas }}
    >
      <FrameHeader title="Pelanggan" onBack={() => router.back()} />
      <Screen edges={[]} style={{ paddingBottom: theme.spacing[24] }}>
        {outletUnavailable ? (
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
            {!online ? (
              <Notice
                tone="neutral"
                message="Menampilkan pelanggan tersimpan. Pelanggan baru didaftarkan lewat aplikasi web."
              />
            ) : null}
            <TextInput
              accessibilityLabel="Cari pelanggan"
              placeholder="Cari nama pelanggan"
              placeholderTextColor={theme.color.text.muted}
              value={query}
              onChangeText={setQuery}
              autoCorrect={false}
              returnKeyType="search"
              style={[
                theme.type("body.lg"),
                {
                  minHeight: theme.size.targetMobile,
                  borderRadius: theme.radius.sm,
                  borderWidth: theme.border.width.hairline,
                  borderColor: theme.color.border.strong,
                  backgroundColor: theme.color.surface.sheet,
                  paddingHorizontal: theme.spacing[12],
                  color: theme.color.text.primary,
                },
              ]}
            />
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
                  title="Belum ada pelanggan tersimpan"
                  body="Pelanggan dimuat saat online. Data ponsel disamarkan di perangkat."
                />
              )
            ) : (
              <View>
                {rows.map((item) => (
                  <View
                    key={item.id}
                    style={{
                      minHeight: theme.size.rowMobile,
                      justifyContent: "center",
                      gap: theme.spacing[2],
                      paddingVertical: theme.spacing[12],
                      paddingHorizontal: theme.spacing[12],
                      borderBottomWidth: theme.border.width.hairline,
                      borderBottomColor: theme.color.border.subtle,
                    }}
                  >
                    <Text
                      numberOfLines={2}
                      style={[theme.type("body.strong"), { color: theme.color.text.primary }]}
                    >
                      {item.name}
                    </Text>
                    <Text
                      style={[theme.type("caption.sm"), { color: theme.color.text.muted }]}
                    >
                      {item.phoneMasked} · {item.vehicleCount} kendaraan
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </>
        )}
      </Screen>
    </SafeAreaView>
  );
}
