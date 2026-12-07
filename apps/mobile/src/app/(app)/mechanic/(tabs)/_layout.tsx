import { Redirect, Tabs } from "expo-router";
import { useColorScheme } from "react-native";
import { useOutlet } from "@/features/outlet/outlet-context";

export default function MechanicTabsLayout() {
  const { capability } = useOutlet();
  const dark = useColorScheme() === "dark";

  if (capability !== "mechanic") return <Redirect href="/home" />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: dark ? "#FBBF24" : "#B45309",
        tabBarInactiveTintColor: dark ? "#94A3B8" : "#64748B",
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Tugas Saya" }} />
      <Tabs.Screen name="vehicles" options={{ title: "Kendaraan" }} />
    </Tabs>
  );
}
