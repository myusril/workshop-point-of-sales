import { Redirect, Stack } from "expo-router";
import { useAuth } from "@/features/auth/session";

export default function AppLayout() {
  const { status } = useAuth();

  if (status !== "authenticated") return <Redirect href="/login" />;

  return <Stack screenOptions={{ headerShown: false }} />;
}
