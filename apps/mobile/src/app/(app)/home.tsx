import { Redirect } from "expo-router";
import { ActivityIndicator, ScrollView, useColorScheme } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LogOut } from "lucide-react-native";
import { Box } from "@/components/ui/box";
import { Button, ButtonText } from "@/components/ui/button";
import { HStack } from "@/components/ui/hstack";
import { Text } from "@/components/ui/text";
import { VStack } from "@/components/ui/vstack";
import { useAuth } from "@/features/auth/session";
import { useOutlet } from "@/features/outlet/outlet-context";

export function HomeScreen() {
  const colorScheme = useColorScheme();
  const { signOut } = useAuth();
  const {
    outlets,
    outlet,
    outletStatus,
    selectOutlet,
    capability,
    capabilityStatus,
    capabilityError,
    retryCapability,
  } = useOutlet();
  const iconColor = colorScheme === "dark" ? "#F8FAFC" : "#0F172A";

  if (outletStatus === "loading" || capabilityStatus === "loading") {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
        <VStack className="flex-1 items-center justify-center gap-3 px-6">
          <ActivityIndicator />
          <Text className="text-sm text-muted-foreground">Memeriksa akses…</Text>
        </VStack>
      </SafeAreaView>
    );
  }

  if (outletStatus === "blocked") {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
        <ScrollView contentContainerClassName="grow gap-5 px-5 py-8">
          <Box className="rounded-2xl border border-border bg-card p-5">
            <VStack space="sm">
              <Text className="text-lg font-semibold text-card-foreground">
                Outlet tidak tersedia
              </Text>
              <Text className="text-base text-muted-foreground">
                Akun belum terhubung ke outlet aktif. Hubungi Admin.
              </Text>
            </VStack>
          </Box>

          {outlets.length > 1 ? (
            <VStack space="sm">
              <Text className="text-sm font-medium text-muted-foreground">Pilih outlet</Text>
              {outlets.map((item) => (
                <Button
                  key={item.id}
                  variant="outline"
                  className="min-h-12 justify-start"
                  onPress={() => selectOutlet(item.id)}
                >
                  <ButtonText>
                    {item.name} · {item.code}
                  </ButtonText>
                </Button>
              ))}
            </VStack>
          ) : null}

          <Button variant="outline" className="h-12" onPress={() => void signOut()}>
            <LogOut size={18} color={iconColor} />
            <ButtonText>Keluar</ButtonText>
          </Button>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (capabilityStatus === "error") {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
        <VStack className="flex-1 justify-center gap-4 px-6">
          <Box className="rounded-2xl border border-border bg-card p-5">
            <Text className="text-base text-card-foreground">
              {capabilityError ?? "Gagal memeriksa akses. Periksa koneksi."}
            </Text>
          </Box>
          <Button className="h-12" onPress={retryCapability}>
            <ButtonText>Coba lagi</ButtonText>
          </Button>
          <Button variant="outline" className="h-12" onPress={() => void signOut()}>
            <ButtonText>Keluar</ButtonText>
          </Button>
        </VStack>
      </SafeAreaView>
    );
  }

  if (capability === "mechanic") return <Redirect href="/mechanic" />;
  if (capability === "till") return <Redirect href="/till" />;

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
      <ScrollView contentContainerClassName="grow gap-5 px-5 py-8">
        <Box className="rounded-2xl border border-border bg-card p-5">
          <VStack space="sm">
            <Text className="text-lg font-semibold text-card-foreground">Outlet</Text>
            <Text className="text-base text-muted-foreground">
              {outlet ? `${outlet.name} · ${outlet.code}` : "Belum ada outlet dipilih."}
            </Text>
          </VStack>
        </Box>
        {outlets.length > 1 ? (
          <VStack space="sm">
            <Text className="text-sm font-medium text-muted-foreground">Pilih outlet</Text>
            {outlets.map((item) => (
              <Button
                key={item.id}
                variant="outline"
                className="min-h-12 justify-start"
                onPress={() => selectOutlet(item.id)}
              >
                <ButtonText>
                  {item.name} · {item.code}
                </ButtonText>
              </Button>
            ))}
          </VStack>
        ) : null}
        <HStack className="justify-between gap-3">
          <Button className="h-12 flex-1" onPress={retryCapability}>
            <ButtonText>Periksa akses</ButtonText>
          </Button>
          <Button variant="outline" className="h-12 flex-1" onPress={() => void signOut()}>
            <LogOut size={18} color={iconColor} />
            <ButtonText>Keluar</ButtonText>
          </Button>
        </HStack>
      </ScrollView>
    </SafeAreaView>
  );
}

export default function HomeRoute() {
  return <HomeScreen />;
}
