import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { LoginInput, OutletSummary, SessionUser } from "@workshop/contracts";
import { ApiClient, ApiRequestError } from "@/lib/api-client";
import { getApiBaseUrl } from "@/lib/env";
import { clearStoredOutletId } from "@/lib/outlet-store";
import { receiptPdfAdapter } from "@/features/printing/pdf-adapter";
import { clearToken, readToken, saveToken } from "@/lib/token-store";

export type AuthStatus = "loading" | "signedOut" | "authenticated";

type AuthContextValue = {
  status: AuthStatus;
  user: SessionUser | null;
  outlets: OutletSummary[];
  token: string | null;
  client: ApiClient;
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
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [session, setSession] = useState<SessionData | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const handleUnauthorized = useCallback(() => {
    void clearToken();
    void clearStoredOutletId();
    void receiptPdfAdapter.clearCache().catch(() => undefined);
    setToken(null);
    setSession(null);
    setStatus("signedOut");
    setMessage("Sesi sudah berakhir. Silakan masuk kembali.");
    queryClient.clear();
  }, [queryClient]);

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
      let storedToken: string | null;
      try {
        storedToken = await readToken();
      } catch {
        if (!cancelled) {
          setStatus("signedOut");
          setMessage("Penyimpanan aman tidak tersedia. Masuk kembali untuk mencoba.");
        }
        return;
      }

      if (!storedToken) {
        if (!cancelled) setStatus("signedOut");
        return;
      }

      try {
        const data = await client.me(storedToken);
        if (cancelled) return;
        setToken(storedToken);
        setSession({ user: data.user, outlets: data.outlets });
        setStatus("authenticated");
        setMessage(null);
      } catch (error) {
        if (cancelled) return;
        const unauthorized = error instanceof ApiRequestError && error.kind === "unauthorized";
        setToken(null);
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
      const { token: issuedToken } = await client.signIn(input);
      await saveToken(issuedToken);
      try {
        const data = await client.me(issuedToken);
        setToken(issuedToken);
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
    await clearStoredOutletId();
    await receiptPdfAdapter.clearCache().catch(() => undefined);
    setToken(null);
    setSession(null);
    setStatus("signedOut");
    setMessage(null);
    queryClient.clear();
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user: session?.user ?? null,
      outlets: session?.outlets ?? [],
      token,
      client,
      message,
      signIn,
      signOut,
    }),
    [status, session, token, client, message, signIn, signOut],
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
