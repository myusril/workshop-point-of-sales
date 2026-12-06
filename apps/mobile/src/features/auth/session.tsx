import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { LoginInput, OutletSummary, SessionUser } from "@workshop/contracts";
import { ApiClient, ApiRequestError } from "@/lib/api-client";
import { getApiBaseUrl } from "@/lib/env";
import { clearToken, readToken, saveToken } from "@/lib/token-store";

export type AuthStatus = "loading" | "signedOut" | "authenticated";

type AuthContextValue = {
  status: AuthStatus;
  user: SessionUser | null;
  outlets: OutletSummary[];
  message: string | null;
  signIn: (input: LoginInput) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

type SessionData = {
  user: SessionUser;
  outlets: OutletSummary[];
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [session, setSession] = useState<SessionData | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const handleUnauthorized = useCallback(() => {
    void clearToken();
    setSession(null);
    setStatus("signedOut");
    setMessage("Sesi sudah berakhir. Silakan masuk kembali.");
  }, []);

  const client = useMemo(
    () =>
      new ApiClient({
        baseUrl: getApiBaseUrl(),
        onUnauthorized: handleUnauthorized,
      }),
    [handleUnauthorized],
  );

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      let token: string | null;
      try {
        token = await readToken();
      } catch {
        if (!cancelled) {
          setStatus("signedOut");
          setMessage("Penyimpanan aman tidak tersedia. Masuk kembali untuk mencoba.");
        }
        return;
      }

      if (!token) {
        if (!cancelled) setStatus("signedOut");
        return;
      }

      try {
        const data = await client.me(token);
        if (cancelled) return;
        setSession({ user: data.user, outlets: data.outlets });
        setStatus("authenticated");
        setMessage(null);
      } catch (error) {
        if (cancelled) return;
        const unauthorized = error instanceof ApiRequestError && error.kind === "unauthorized";
        setSession(null);
        setStatus("signedOut");
        setMessage(
          unauthorized
            ? "Sesi sudah berakhir. Silakan masuk kembali."
            : "Tidak dapat memverifikasi sesi. Periksa koneksi Anda.",
        );
      }
    }

    void hydrate();

    return () => {
      cancelled = true;
    };
  }, [client]);

  const signIn = useCallback(
    async (input: LoginInput) => {
      setMessage(null);
      const { token } = await client.signIn(input);
      await saveToken(token);
      try {
        const data = await client.me(token);
        setSession({ user: data.user, outlets: data.outlets });
        setStatus("authenticated");
      } catch (error) {
        await clearToken();
        throw error;
      }
    },
    [client],
  );

  const signOut = useCallback(async () => {
    await clearToken();
    setSession(null);
    setStatus("signedOut");
    setMessage(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user: session?.user ?? null,
      outlets: session?.outlets ?? [],
      message,
      signIn,
      signOut,
    }),
    [status, session, message, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return value;
}
