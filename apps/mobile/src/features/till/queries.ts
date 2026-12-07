import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import type { PaymentStatus } from "@workshop/contracts";
import { useAuth } from "@/features/auth/session";
import type { ListQuery } from "@/lib/api-client";

export function useOutletDetail(outletId: string | null) {
  const { client, token } = useAuth();
  return useQuery({
    queryKey: ["outlet", outletId],
    queryFn: () => {
      if (!token || !outletId) throw new Error("missing outlet");
      return client.getOutlet(outletId, token);
    },
    enabled: Boolean(token && outletId),
  });
}

export function useCustomers(outletId: string | null, q: string) {
  const { client, token } = useAuth();
  return useQuery({
    queryKey: ["customers", outletId, q],
    queryFn: () => {
      if (!token || !outletId) throw new Error("missing outlet");
      return client.listCustomers(outletId, { limit: 20, q: q || undefined }, token);
    },
    enabled: Boolean(token && outletId),
  });
}

export function useVehicles(outletId: string | null, customerId: string | null, q: string) {
  const { client, token } = useAuth();
  return useQuery({
    queryKey: ["vehicles", outletId, customerId, q],
    queryFn: () => {
      if (!token || !outletId) throw new Error("missing outlet");
      return client.listVehicles(
        outletId,
        { limit: 20, customerId: customerId ?? undefined, q: q || undefined },
        token,
      );
    },
    enabled: Boolean(token && outletId),
  });
}

export function useStock(outletId: string | null, q: string) {
  const { client, token } = useAuth();
  return useQuery({
    queryKey: ["stock", outletId, q],
    queryFn: () => {
      if (!token || !outletId) throw new Error("missing outlet");
      return client.listStock(outletId, { limit: 20, q: q || undefined }, token);
    },
    enabled: Boolean(token && outletId),
  });
}

export function useMechanics(outletId: string | null) {
  const { client, token } = useAuth();
  return useQuery({
    queryKey: ["mechanics", outletId],
    queryFn: () => {
      if (!token || !outletId) throw new Error("missing outlet");
      return client.listMechanics(outletId, token);
    },
    enabled: Boolean(token && outletId),
  });
}

export type TransactionFilters = {
  q: string;
  paymentStatus: PaymentStatus | "all";
};

export function useTransactionsInfinite(
  outletId: string | null,
  filters: TransactionFilters,
  limit = 20,
) {
  const { client, token } = useAuth();
  return useInfiniteQuery({
    queryKey: ["transactions", outletId, filters],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => {
      if (!token || !outletId) throw new Error("missing outlet");
      return client.listTransactions(
        outletId,
        {
          limit,
          cursor: pageParam,
          q: filters.q || undefined,
          paymentStatus: filters.paymentStatus,
          status: "all",
        },
        token,
      );
    },
    getNextPageParam: (last) => last.nextCursor,
    enabled: Boolean(token && outletId),
  });
}

export function useRecentTransactions(outletId: string | null, limit = 5) {
  const { client, token } = useAuth();
  return useQuery({
    queryKey: ["transactions", outletId, { recent: limit }],
    queryFn: () => {
      if (!token || !outletId) throw new Error("missing outlet");
      return client.listTransactions(outletId, { limit, status: "all" }, token);
    },
    enabled: Boolean(token && outletId),
  });
}

export function useTransaction(outletId: string | null, transactionId: string | null) {
  const { client, token } = useAuth();
  return useQuery({
    queryKey: ["transaction", outletId, transactionId],
    queryFn: () => {
      if (!token || !outletId || !transactionId) throw new Error("missing transaction");
      return client.getTransaction(outletId, transactionId, token);
    },
    enabled: Boolean(token && outletId && transactionId),
  });
}

export function useMechanicTransaction(outletId: string | null, transactionId: string | null) {
  const { client, token } = useAuth();
  return useQuery({
    queryKey: ["mechanic-transaction", outletId, transactionId],
    queryFn: () => {
      if (!token || !outletId || !transactionId) throw new Error("missing transaction");
      return client.getMechanicTransaction(outletId, transactionId, token);
    },
    enabled: Boolean(token && outletId && transactionId),
  });
}

export function useMechanicWorkload(outletId: string | null, range: { from: string; to: string }) {
  const { client, token } = useAuth();
  return useInfiniteQuery({
    queryKey: ["mechanic-workload", outletId, range.from, range.to],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => {
      if (!token || !outletId) throw new Error("missing outlet");
      return client.getMechanicWorkload(
        outletId,
        { from: range.from, to: range.to, limit: 20, cursor: pageParam },
        token,
      );
    },
    getNextPageParam: (last) => last.nextCursor,
    enabled: Boolean(token && outletId),
  });
}

export function useMechanicVehicleHistory(outletId: string | null, vehicleId: string | null) {
  const { client, token } = useAuth();
  return useInfiniteQuery({
    queryKey: ["vehicle-history", outletId, vehicleId],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => {
      if (!token || !outletId || !vehicleId) throw new Error("missing vehicle");
      return client.getMechanicVehicleHistory(
        outletId,
        vehicleId,
        { limit: 20, cursor: pageParam },
        token,
      );
    },
    getNextPageParam: (last) => last.nextCursor,
    enabled: Boolean(token && outletId && vehicleId),
  });
}

export function flattenPages<T extends { id: string }>(pages: { data: T[] }[] | undefined): T[] {
  if (!pages) return [];
  const seen = new Set<string>();
  const result: T[] = [];
  for (const page of pages) {
    for (const item of page.data) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      result.push(item);
    }
  }
  return result;
}

export type { ListQuery };
