import { Redirect } from "expo-router";
import { Stack } from "expo-router";
import { useAuth } from "@/features/auth/session";
import { OutletProvider } from "@/features/outlet/outlet-context";

export default function AppLayout() {
  const { status } = useAuth();

  if (status !== "authenticated") return <Redirect href="/login" />;

  return (
    <OutletProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </OutletProvider>
  );
}
