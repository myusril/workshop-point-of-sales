import { Redirect, Stack } from "expo-router";
import { useOutlet } from "@/features/outlet/outlet-context";

export default function TillLayout() {
  const { capability } = useOutlet();

  if (capability !== "till") return <Redirect href="/home" />;

  return <Stack screenOptions={{ headerShown: false }} />;
}
