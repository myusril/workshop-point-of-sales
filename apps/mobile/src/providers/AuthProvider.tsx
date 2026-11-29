import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { canOverrideStock, sessionFromLogin, type StoredSession } from "@/src/auth/session-store";
import { checkPin, createPinRecord } from "@/src/auth/pin";
import {
  clearOutletScopedCaches,
  countPendingForOutlet,
  countQueue,
  purgeLocalData,
} from "@/src/db/repository";
import { getRuntime } from "@/src/providers/runtime";
import { clearReceiptFiles } from "@/src/printing/receipt-files";

/**
 * Session lifecycle for the shared counter device.
 *
 * The bearer token and the staff snapshot live only in secure storage. Sign-out,
 * a revoked token, or an expired session wipes the local personal-data cache and
 * the queue, so the next person at the counter cannot read the previous user's
 * customers or unsynced sales.
 */

export type AuthStatus = "loading" | "signedOut" | "locked" | "signedIn";

export class QueueNotEmptyError extends Error {
  readonly pending: number;

  constructor(pending: number) {
    super(`${pending} transaksi belum tersinkron.`);
    this.name = "QueueNotEmptyError";
    this.pending = pending;
  }
}

export interface SignOutOptions {
  /** True only after the cashier confirmed the destructive local wipe. */
  discardUnsynced: boolean;
}

export interface UnlockResult {
  ok: boolean;
  message?: string;
  requiresFullLogin?: boolean;
}

export interface SwitchOutletResult {
  /** The outlet the server pinned; `null` when no active outlet is available. */
  outletId: string | null;
}

export interface AuthContextValue {
  status: AuthStatus;
  session: StoredSession | null;
  /**
   * The active outlet when it is still assigned and active; `null` when the
   * session's pinned outlet is unavailable. Screens must not load outlet-scoped
   * data while this is `null`.
   */
  activeOutletId: string | null;
  /** Signed in, but the pinned outlet is no longer assigned or active. */
  outletUnavailable: boolean;
  hasPin: boolean;
  message: string | null;
  canOverrideStock: boolean;
  signIn: (identifier: string, password: string) => Promise<void>;
  signOut: (options: SignOutOptions) => Promise<void>;
  forgetDevice: () => Promise<void>;
  lock: () => void;
  unlock: (pin: string) => Promise<UnlockResult>;
  setPin: (pin: string) => Promise<void>;
  switchOutlet: (outletId: string) => Promise<SwitchOutletResult>;
  expireSession: () => Promise<void>;
  pendingCount: () => Promise<number>;
  clearMessage: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function expired(session: StoredSession, now = Date.now()): boolean {
  const at = Date.parse(session.sessionExpiresAt);
  return Number.isFinite(at) && at <= now;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [session, setSession] = useState<StoredSession | null>(null);
  const [hasPin, setHasPin] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const mounted = useRef(true);
  const unavailablePurgedFor = useRef<string | null>(null);

  // The server only returns active, assigned outlets, so a pinned id that is no
  // longer in the list means the outlet was deactivated. Deriving instead of
  // remembering a null keeps the persisted snapshot schema unchanged and still
  // fails closed after an offline restart.
  const activeOutletId = useMemo(() => {
    if (!session) return null;
    const outlet = session.outlets.find((entry) => entry.id === session.activeOutletId);
    return outlet && outlet.isActive ? outlet.id : null;
  }, [session]);
  const outletUnavailable = session !== null && activeOutletId === null;

  // An unavailable outlet must not leave the previous outlet's read cache on
  // disk for the next outlet choice to pick up. The guard runs once per pinned
  // id so a failed statement does not retry on every render.
  useEffect(() => {
    if (!outletUnavailable) {
      unavailablePurgedFor.current = null;
      return;
    }
    const key = session?.activeOutletId ?? "";
    if (unavailablePurgedFor.current === key) return;
    unavailablePurgedFor.current = key;
    getRuntime().cacheGeneration.current += 1;
    clearReceiptFiles();
    void clearOutletScopedCaches(getRuntime().db).catch(() => {
      if (mounted.current) {
        setMessage(
          "Data outlet sebelumnya gagal dibersihkan dari perangkat. Keluar lalu masuk kembali untuk membersihkannya.",
        );
      }
    });
  }, [outletUnavailable, session?.activeOutletId]);

  const clearLocalSession = useCallback(
    async (withMessage: string | null) => {
      getRuntime().token.current = null;
      getRuntime().cacheGeneration.current += 1;
      clearReceiptFiles();
      await getRuntime().sessionStore.clear();
      setSession(null);
      setHasPin(false);
      setStatus("signedOut");
      setMessage(withMessage);
    },
    [],
  );

  /**
   * A 401 means the bearer token is gone, not that the paid sales are invalid.
   * Read-only personal data is cleared immediately; `local_orders` and the
   * outbox stay so re-signing-in can finish the sync with the same client keys.
   * Only the explicit destructive sign-out confirmation purges the queue.
   */
  const handleUnauthorised = useCallback(async () => {
    let pending = 0;
    getRuntime().cacheGeneration.current += 1;
    try {
      const counts = await countQueue(getRuntime().db);
      pending =
        counts.QUEUED + counts.SENDING + counts.RETRY + counts.CONFLICT + counts.FAILED;
      await clearOutletScopedCaches(getRuntime().db);
    } catch {
      // A storage failure must not hide the terminal sign-in state.
    } finally {
      await clearLocalSession(
        pending > 0
          ? `Sesi berakhir atau perangkat dicabut. ${pending} transaksi tersimpan di perangkat; masuk kembali untuk menyinkronkan.`
          : "Sesi berakhir atau perangkat dicabut. Masuk kembali untuk melanjutkan.",
      );
    }
  }, [clearLocalSession]);

  useEffect(() => {
    mounted.current = true;
    getRuntime().events.onUnauthorised = handleUnauthorised;
    return () => {
      mounted.current = false;
      getRuntime().events.onUnauthorised = undefined;
    };
  }, [handleUnauthorised]);

  useEffect(() => {
    (async () => {
      const token = await getRuntime().sessionStore.getToken();
      const stored = await getRuntime().sessionStore.load();
      const pin = await getRuntime().sessionStore.getPin();
      const pinRecordExists = await getRuntime().sessionStore.hasPinRecord();
      if (!mounted.current) return;
      // A stored session with an unreadable PIN verifier fails closed: the user
      // must sign in again instead of silently enrolling a replacement PIN.
      if (stored && pinRecordExists && !pin) {
        await getRuntime().sessionStore.clear();
        getRuntime().token.current = null;
        await clearOutletScopedCaches(getRuntime().db);
        if (mounted.current) setStatus("signedOut");
        return;
      }
      setHasPin(Boolean(pin));
      if (!token || !stored || expired(stored)) {
        await getRuntime().sessionStore.clear();
        getRuntime().token.current = null;
        // An expired/absent session must not leave the previous user's
        // customer/vehicle cache readable to the next sign-in.
        await clearOutletScopedCaches(getRuntime().db);
        if (mounted.current) setStatus("signedOut");
        return;
      }
      getRuntime().token.current = token;
      setSession(stored);
      setStatus(pin ? "locked" : "signedIn");
      // Reconcile role/actions/outlet policy with the server when reachable.
      try {
        const payload = await getRuntime().endpoints.session();
        const current = await getRuntime().sessionStore.load();
        if (current && mounted.current) {
          const reconciled: StoredSession = {
            ...current,
            user: payload.user,
            activeOutletId: payload.session.activeOutletId ?? current.activeOutletId,
            outlets: payload.outlets,
            allowedActions: payload.allowedActions,
            idleTimeoutMinutes: payload.session.idleTimeoutMinutes,
            sessionExpiresAt: payload.session.expiresAt,
          };
          await getRuntime().sessionStore.save(reconciled);
          setSession(reconciled);
        }
      } catch {
        // Offline launch keeps the stored snapshot; the next API call reconciles.
      }
    })();
  }, []);

  const signIn = useCallback(
    async (identifier: string, password: string) => {
      setMessage(null);
      const response = await getRuntime().endpoints.login({
        identifier,
        password,
        surface: "mobile",
      });
      if (!response.token) {
        throw new Error("Server tidak mengirim kredensial perangkat. Hubungi administrator.");
      }
      await getRuntime().sessionStore.clearPin();
      const nextSession = sessionFromLogin(response);
      getRuntime().cacheGeneration.current += 1;
      // Always drop the previous read cache: a failed fail-closed switch can
      // leave rows behind with no stored session to compare against.
      await clearOutletScopedCaches(getRuntime().db);
      getRuntime().token.current = response.token;
      await getRuntime().sessionStore.setToken(response.token);
      await getRuntime().sessionStore.save(nextSession);
      setSession(nextSession);
      setHasPin(false);
      setStatus("signedIn");
      setMessage(null);
    },
    [],
  );

  const signOut = useCallback(
    async (options: SignOutOptions) => {
      const counts = await countQueue(getRuntime().db);
      const pending =
        counts.QUEUED + counts.SENDING + counts.RETRY + counts.CONFLICT + counts.FAILED;
      if (pending > 0 && !options.discardUnsynced) {
        throw new QueueNotEmptyError(pending);
      }
      try {
        await getRuntime().endpoints.logout();
      } catch {
        // Best effort: an offline sign-out still clears the local credential.
      }
      await purgeLocalData(getRuntime().db);
      await clearLocalSession(null);
    },
    [clearLocalSession],
  );

  /** Forgets the cached session but keeps the unsynced queue for the next sign-in. */
  const forgetDevice = useCallback(async () => {
    getRuntime().cacheGeneration.current += 1;
    try {
      await getRuntime().endpoints.logout();
    } catch {
      // Best effort; the local credential is removed either way.
    }
    // The next user must not see the previous user's cached customers/vehicles.
    await clearOutletScopedCaches(getRuntime().db);
    await clearLocalSession(
      "Masuk dengan kata sandi. Transaksi yang belum tersinkron tetap tersimpan di perangkat.",
    );
  }, [clearLocalSession]);

  const lock = useCallback(() => {
    if (hasPin) setStatus("locked");
  }, [hasPin]);

  const unlock = useCallback(
    async (pin: string): Promise<UnlockResult> => {
      const current = await getRuntime().sessionStore.load();
      if (current && expired(current)) {
        await clearOutletScopedCaches(getRuntime().db);
        await clearLocalSession(
          "Sesi berakhir karena tidak ada aktivitas. Masuk kembali; transaksi tersimpan tetap ada.",
        );
        return { ok: false, requiresFullLogin: true, message: "Sesi berakhir." };
      }
      const record = await getRuntime().sessionStore.getPin();
      if (!record) {
        return {
          ok: false,
          requiresFullLogin: true,
          message: "PIN perangkat tidak tersedia. Masuk dengan kata sandi.",
        };
      }
      const result = await checkPin(pin, record);
      await getRuntime().sessionStore.setPin(result.next);
      if (result.status === "ok") {
        setStatus("signedIn");
        return { ok: true };
      }
      if (result.status === "locked") {
        return {
          ok: false,
          message: result.requiresFullLogin
            ? "Percobaan PIN terlalu sering. Masuk dengan kata sandi untuk melanjutkan."
            : `Tunggu ${result.waitSeconds} detik sebelum mencoba lagi.`,
          requiresFullLogin: result.requiresFullLogin,
        };
      }
      return {
        ok: false,
        message: `PIN salah. Sisa ${result.remaining} percobaan sebelum jeda.`,
      };
    },
    [clearLocalSession],
  );

  const setPin = useCallback(
    async (pin: string) => {
      const record = await createPinRecord(pin);
      await getRuntime().sessionStore.setPin(record);
      setHasPin(true);
    },
    [],
  );

  const switchOutlet = useCallback(
    async (outletId: string): Promise<SwitchOutletResult> => {
      const runtime = getRuntime();
      const stored = await runtime.sessionStore.load();
      if (!stored) throw new Error("Sesi berakhir. Masuk kembali untuk melanjutkan.");
      if (!stored.outlets.some((outlet) => outlet.id === outletId && outlet.isActive)) {
        throw new Error("Outlet tersebut tidak tersedia untuk akun Anda.");
      }
      if (stored.activeOutletId === outletId) return { outletId };

      // The queue belongs to the outlet being left. Block while it still exists,
      // but do not let a preserved queue for an unavailable outlet trap the
      // recovery switch (that queue has no syncable active outlet anymore).
      const currentAvailable = stored.outlets.some(
        (outlet) => outlet.id === stored.activeOutletId && outlet.isActive,
      );
      if (currentAvailable) {
        const pending = await countPendingForOutlet(runtime.db, stored.activeOutletId);
        if (pending > 0) throw new QueueNotEmptyError(pending);
      }

      // The server call runs before any local mutation: an offline or denied
      // switch leaves the selected outlet, its session, and its cache untouched.
      const payload = await runtime.endpoints.switchOutlet(outletId);
      const resolved = payload.session.activeOutletId;
      if (!resolved) {
        // The server accepted the call but pinned no outlet. Keeping the old pin
        // would mix scopes; drop the read cache and credential, then fail closed.
        try {
          await runtime.endpoints.logout();
        } catch {
          // Best effort; the local credential is cleared either way.
        }
        await clearOutletScopedCaches(runtime.db);
        await clearLocalSession(
          "Outlet tujuan tidak aktif. Masuk kembali untuk melanjutkan.",
        );
        throw new Error("Outlet tujuan tidak aktif. Masuk kembali untuk melanjutkan.");
      }
      const next: StoredSession = {
        ...stored,
        user: payload.user,
        activeOutletId: resolved,
        idleTimeoutMinutes: payload.session.idleTimeoutMinutes,
        sessionExpiresAt: payload.session.expiresAt,
        outlets: payload.outlets,
        allowedActions: payload.allowedActions,
      };

      // Abort any in-flight refresh before it can rewrite the outlet we leave.
      runtime.cacheGeneration.current += 1;
      try {
        // Purge before the visible label flips, so no previous-outlet row can
        // ever be rendered under the new outlet's name.
        await clearOutletScopedCaches(runtime.db);
        clearReceiptFiles();
        await runtime.sessionStore.save(next);
      } catch {
        // The server already pinned the device token to the new outlet, so
        // continuing with the old label would mix scopes. Fail closed; the
        // outbox and paid sales stay on disk for the next sign-in.
        try {
          await runtime.endpoints.logout();
        } catch {
          // Best effort: the local credential is cleared either way.
        }
        await clearLocalSession(
          "Outlet baru gagal disimpan di perangkat. Masuk kembali; transaksi tersimpan tetap ada.",
        );
        throw new Error(
          "Outlet baru belum tersimpan di perangkat. Masuk kembali untuk melanjutkan.",
        );
      }
      setSession(next);
      return { outletId: resolved };
    },
    [clearLocalSession],
  );

  /** Called by the auto-lock timer when the absolute session expiry passes. */
  const expireSession = useCallback(async () => {
    getRuntime().cacheGeneration.current += 1;
    try {
      await getRuntime().endpoints.logout();
    } catch {
      // The session is already unusable locally; revocation is best effort.
    }
    await clearOutletScopedCaches(getRuntime().db);
    await clearLocalSession(
      "Sesi berakhir karena tidak ada aktivitas. Masuk kembali; transaksi tersimpan tetap ada.",
    );
  }, [clearLocalSession]);

  const pendingCount = useCallback(async () => {
    const counts = await countQueue(getRuntime().db);
    return counts.QUEUED + counts.SENDING + counts.RETRY + counts.CONFLICT + counts.FAILED;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      session,
      activeOutletId,
      outletUnavailable,
      hasPin,
      message,
      canOverrideStock: canOverrideStock(session),
      signIn,
      signOut,
      forgetDevice,
      lock,
      unlock,
      setPin,
      switchOutlet,
      expireSession,
      pendingCount,
      clearMessage: () => setMessage(null),
    }),
    [
      status,
      session,
      activeOutletId,
      outletUnavailable,
      hasPin,
      message,
      signIn,
      signOut,
      forgetDevice,
      lock,
      unlock,
      setPin,
      switchOutlet,
      expireSession,
      pendingCount,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("AuthProvider is missing.");
  return value;
}
