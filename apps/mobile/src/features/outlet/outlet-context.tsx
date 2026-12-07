import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AppState } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { OutletSummary } from "@workshop/contracts";
import { useAuth } from "@/features/auth/session";
import { clearStoredOutletId, readStoredOutletId, saveStoredOutletId } from "@/lib/outlet-store";
import {
  deriveCapability,
  type Capability,
  type CapabilityStatus,
} from "@/features/outlet/capability";

type OutletContextValue = {
  outlets: OutletSummary[];
  outlet: OutletSummary | null;
  outletStatus: "loading" | "ready" | "blocked";
  selectedOutletId: string | null;
  selectOutlet: (outletId: string) => void;
  capability: Capability | null;
  capabilityStatus: CapabilityStatus;
  capabilityError: string | null;
  retryCapability: () => void;
};

const OutletContext = createContext<OutletContextValue | null>(null);

const PROBE_STALE_MS = 5 * 60_000;

export function OutletProvider({ children }: { children: ReactNode }) {
  const { user, outlets, token, client } = useAuth();
  const queryClient = useQueryClient();
  const [selectedOutletId, setSelectedOutletId] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const lastProbeAt = useRef(0);

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      const stored = await readStoredOutletId().catch(() => null);
      if (cancelled) return;
      const known = outlets.some((outlet) => outlet.id === stored);
      const nextId = known ? stored : (outlets[0]?.id ?? null);
      setSelectedOutletId(nextId);
      setHydrated(true);
      if (nextId && nextId !== stored) {
        void saveStoredOutletId(nextId);
      }
      if (!nextId) {
        void clearStoredOutletId();
      }
    }

    void hydrate();

    return () => {
      cancelled = true;
    };
  }, [outlets]);

  const outlet = useMemo(
    () => outlets.find((item) => item.id === selectedOutletId) ?? null,
    [outlets, selectedOutletId],
  );

  const selectOutlet = useCallback(
    (outletId: string) => {
      setSelectedOutletId(outletId);
      void saveStoredOutletId(outletId);
      queryClient.clear();
    },
    [queryClient],
  );

  const isOwner = user?.isOwner === true;
  const probeEnabled = Boolean(token && outlet && !isOwner);

  const probe = useQuery({
    queryKey: ["capability", outlet?.id],
    queryFn: async () => {
      if (!token || !outlet) throw new Error("missing outlet");
      await client.listTransactions(outlet.id, { limit: 1 }, token);
      return true;
    },
    enabled: probeEnabled,
    staleTime: PROBE_STALE_MS,
    retry: false,
  });

  useEffect(() => {
    if (probe.isSuccess || probe.isError) {
      lastProbeAt.current = Date.now();
    }
  }, [probe.isSuccess, probe.isError]);

  const derived = deriveCapability({
    isOwner,
    error: probe.error ?? null,
  });
  const blocked = derived.status === "blocked";
  const activeOutlet = blocked ? null : outlet;
  const activeSelectedOutletId = blocked ? null : selectedOutletId;

  useEffect(() => {
    if (blocked) {
      void clearStoredOutletId();
    }
  }, [blocked]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      if (!probeEnabled) return;
      if (Date.now() - lastProbeAt.current < PROBE_STALE_MS) return;
      void probe.refetch();
    });
    return () => subscription.remove();
  }, [probe, probeEnabled]);

  const refetchCapability = probe.refetch;
  const retryCapability = useCallback(() => {
    void refetchCapability();
  }, [refetchCapability]);

  const capabilityStatus: CapabilityStatus =
    !hydrated || !activeOutlet
      ? "blocked"
      : isOwner
        ? "ready"
        : probe.isPending
          ? "loading"
          : derived.status === "unauthorized"
            ? "error"
            : derived.status;

  const value = useMemo<OutletContextValue>(
    () => ({
      outlets,
      outlet: activeOutlet,
      outletStatus: hydrated ? (activeOutlet ? "ready" : "blocked") : "loading",
      selectedOutletId: activeSelectedOutletId,
      selectOutlet,
      capability:
        capabilityStatus === "ready" && derived.status === "ready" ? derived.capability : null,
      capabilityStatus,
      capabilityError: derived.status === "error" ? derived.message : null,
      retryCapability,
    }),
    [
      outlets,
      activeOutlet,
      hydrated,
      activeSelectedOutletId,
      selectOutlet,
      derived,
      capabilityStatus,
      retryCapability,
    ],
  );

  return <OutletContext.Provider value={value}>{children}</OutletContext.Provider>;
}

export function useOutlet(): OutletContextValue {
  const value = useContext(OutletContext);
  if (!value) {
    throw new Error("useOutlet must be used inside OutletProvider");
  }
  return value;
}
