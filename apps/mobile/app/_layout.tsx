import { useEffect } from "react";
import {
  IBMPlexMono_400Regular,
  IBMPlexMono_500Medium,
} from "@expo-google-fonts/ibm-plex-mono";
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
} from "@expo-google-fonts/inter";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { PortalHost } from "@rn-primitives/portal";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AuthProvider, useAuth } from "@/src/providers/AuthProvider";
import { AutoLock } from "@/src/providers/AutoLock";
import { RuntimeProvider } from "@/src/providers/RuntimeProvider";
import { SaleProvider } from "@/src/providers/SaleProvider";
import { SessionGate } from "@/src/providers/SessionGate";
import { SyncProvider } from "@/src/providers/SyncProvider";
import { ThemeProvider, useTheme } from "@/src/theme/ThemeProvider";

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

function SaleBoundary() {
  const { session } = useAuth();
  const identity = session
    ? `${session.user.id}:${session.activeOutletId}`
    : "signed-out";
  return (
    <SaleProvider key={identity}>
      <AutoLock>
        <SessionGate />
        <Stack screenOptions={{ headerShown: false, animation: "fade" }} />
      </AutoLock>
    </SaleProvider>
  );
}

function AppShell() {
  const theme = useTheme();
  return (
    <>
      <StatusBar style={theme.mode === "dark" ? "light" : "dark"} />
      <RuntimeProvider>
        <AuthProvider>
          <SyncProvider>
            <SaleBoundary />
          </SyncProvider>
        </AuthProvider>
      </RuntimeProvider>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    IBMPlexMono_400Regular,
    IBMPlexMono_500Medium,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      void SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AppShell />
        <PortalHost />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
