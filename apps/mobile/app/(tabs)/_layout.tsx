import { Tabs } from "expo-router";
import { useWindowDimensions, View } from "react-native";

import { useAuth } from "@/src/providers/AuthProvider";
import { useTheme } from "@/src/theme/ThemeProvider";
import { AppTabBar } from "@/src/ui/tab-bar";

/**
 * Five task-named tabs (Meja v6): Beranda, Pesanan, Jual center, Stok, and
 * Lainnya. A Mechanic sees four tabs and no Jual action. The same routes render
 * as a left rail at >= 600 dp and a bottom bar below it.
 */
export default function TabsLayout() {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const { session } = useAuth();
  const role = session?.user.role ?? "CASHIER";
  const showSale = role !== "MECHANIC";
  const rail = width >= 600;

  return (
    <Tabs
      tabBar={(props) => <AppTabBar {...props} mode={rail ? "rail" : "bottom"} />}
      screenOptions={{
        headerShown: false,
        tabBarPosition: rail ? "left" : "bottom",
        tabBarHideOnKeyboard: true,
        sceneStyle: { backgroundColor: theme.color.surface.canvas },
        tabBarStyle: rail
          ? {
              width: width < 768 ? theme.size.railCompact : theme.size.rail,
              backgroundColor: theme.color.surface.frame,
              borderTopWidth: 0,
              borderRightWidth: 0,
            }
          : {
              backgroundColor: theme.color.surface.sheet,
              borderTopColor: theme.color.border.subtle,
            },
        tabBarBackground: () => (
          <View
            style={{
              flex: 1,
              backgroundColor: rail ? theme.color.surface.frame : theme.color.surface.sheet,
            }}
          />
        ),
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Beranda" }} />
      <Tabs.Screen name="pesanan" options={{ title: "Pesanan" }} />
      <Tabs.Screen
        name="jual"
        options={{
          title: "Jual",
          href: showSale ? undefined : null,
        }}
      />
      <Tabs.Screen name="stok" options={{ title: "Stok" }} />
      <Tabs.Screen name="lainnya" options={{ title: "Lainnya" }} />
    </Tabs>
  );
}
