import { useState } from "react";
import { LogOut } from "lucide-react-native";
import { Pressable, ScrollView, useColorScheme } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Box } from "@/components/ui/box";
import { Button, ButtonText } from "@/components/ui/button";
import { HStack } from "@/components/ui/hstack";
import { Text } from "@/components/ui/text";
import { VStack } from "@/components/ui/vstack";
import { useAuth } from "@/features/auth/session";

export function HomeScreen() {
  const colorScheme = useColorScheme();
  const { user, outlets, signOut } = useAuth();
  const [outletId, setOutletId] = useState<string | null>(outlets[0]?.id ?? null);
  const iconColor = colorScheme === "dark" ? "#F8FAFC" : "#0F172A";

  const activeOutlet = outlets.find((outlet) => outlet.id === outletId) ?? outlets[0] ?? null;

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
      <ScrollView contentContainerClassName="grow gap-6 px-5 py-6">
        <HStack className="items-start justify-between gap-4">
          <VStack space="xs" className="flex-1">
            <Text className="text-sm text-muted-foreground">Selamat datang</Text>
            <Text className="text-2xl font-bold text-foreground">{user?.name ?? "Pengguna"}</Text>
          </VStack>
          <Box className="h-11 w-11 items-center justify-center rounded-xl bg-primary">
            <Text className="text-lg font-bold text-primary-foreground">W</Text>
          </Box>
        </HStack>

        <VStack space="sm">
          <Text className="text-sm font-medium text-muted-foreground">Konteks outlet</Text>
          {activeOutlet ? (
            <Box className="rounded-2xl border border-border bg-card p-5">
              <VStack space="xs">
                <Text className="text-lg font-semibold text-card-foreground">
                  {activeOutlet.name}
                </Text>
                <Text className="text-sm text-muted-foreground">
                  Kode outlet: {activeOutlet.code}
                </Text>
                <Text className="text-sm text-muted-foreground">
                  {activeOutlet.isActive ? "Outlet aktif" : "Outlet tidak aktif"}
                </Text>
              </VStack>
            </Box>
          ) : (
            <Box className="rounded-2xl border border-border bg-card p-5">
              <Text className="text-base text-card-foreground">
                Akun ini belum ditugaskan ke outlet mana pun.
              </Text>
            </Box>
          )}
        </VStack>

        {outlets.length > 1 ? (
          <VStack space="sm">
            <Text className="text-sm font-medium text-muted-foreground">Pilih outlet</Text>
            <VStack space="sm">
              {outlets.map((outlet) => {
                const selected = outlet.id === activeOutlet?.id;
                return (
                  <Pressable
                    key={outlet.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`Pilih outlet ${outlet.name}`}
                    onPress={() => setOutletId(outlet.id)}
                    className={`min-h-12 justify-center rounded-xl border px-4 py-3 ${
                      selected ? "border-ring bg-accent" : "border-border bg-card"
                    }`}
                  >
                    <Text className="text-base font-medium text-foreground">{outlet.name}</Text>
                    <Text className="text-sm text-muted-foreground">{outlet.code}</Text>
                  </Pressable>
                );
              })}
            </VStack>
          </VStack>
        ) : null}

        <Box className="rounded-2xl border border-dashed border-border bg-card p-5">
          <Text className="text-sm text-muted-foreground">
            Modul transaksi, stok, dan pembelian akan tersedia pada tahap berikutnya.
          </Text>
        </Box>

        <Button
          variant="outline"
          accessibilityLabel="Keluar"
          aria-label="Keluar"
          onPress={() => {
            void signOut();
          }}
          className="h-12 w-full rounded-lg"
        >
          <LogOut size={18} color={iconColor} />
          <ButtonText>Keluar</ButtonText>
        </Button>
      </ScrollView>
    </SafeAreaView>
  );
}
