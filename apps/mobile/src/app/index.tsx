import { Redirect } from "expo-router";
import { useAuth } from "@/features/auth/session";

export default function IndexRoute() {
  const { status } = useAuth();

  if (status === "loading") return null;
  return <Redirect href={status === "authenticated" ? "/home" : "/login"} />;
}
