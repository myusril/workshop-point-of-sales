import { Redirect, Stack } from "expo-router";
import { useOutlet } from "@/features/outlet/outlet-context";

export default function MechanicLayout() {
  const { capability } = useOutlet();

  if (capability !== "mechanic") return <Redirect href="/home" />;

  return <Stack screenOptions={{ headerShown: false }} />;
}
