import { Redirect } from "expo-router";
import { ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CircleAlert, Info, LogOut } from "lucide-react-native";
import { Alert, AlertIcon, AlertText } from "@/components/ui/alert";
import { Illustration } from "@/components/app/illustration";
import { Button, ButtonIcon, ButtonText } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { HStack } from "@/components/ui/hstack";
import { Spinner } from "@/components/ui/spinner";
import { Text } from "@/components/ui/text";
import { VStack } from "@/components/ui/vstack";
import { useAuth } from "@/features/auth/session";
import { useOutlet } from "@/features/outlet/outlet-context";

export function HomeScreen() {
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

  if (outletStatus === "loading" || capabilityStatus === "loading") {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
        <VStack className="flex-1 items-center justify-center gap-3 px-6">
          <Spinner />
          <Text className="text-sm text-muted-foreground">Memeriksa akses…</Text>
        </VStack>
      </SafeAreaView>
    );
  }

  if (outletStatus === "blocked") {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
        <ScrollView contentContainerClassName="grow gap-5 px-5 py-8">
          <Illustration name="no-outlet" width={160} height={120} />
          <Alert accessibilityRole="alert">
            <AlertIcon as={Info} />
            <AlertText>
              Outlet tidak tersedia. Akun belum terhubung ke outlet aktif. Hubungi Admin.
            </AlertText>
          </Alert>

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
            <ButtonIcon as={LogOut} />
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
          <Alert variant="destructive" accessibilityRole="alert">
            <AlertIcon as={CircleAlert} />
            <AlertText>{capabilityError ?? "Gagal memeriksa akses. Periksa koneksi."}</AlertText>
          </Alert>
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
        <Card className="gap-0 rounded-2xl p-5">
          <VStack space="sm">
            <Text className="text-lg font-semibold text-card-foreground">Outlet</Text>
            <Text className="text-base text-muted-foreground">
              {outlet ? `${outlet.name} · ${outlet.code}` : "Belum ada outlet dipilih."}
            </Text>
          </VStack>
        </Card>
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
            <ButtonIcon as={LogOut} />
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
