"use client";

import * as React from "react";

export type PosCatalogueTab = "parts" | "services";

type PosWorkspaceValue = {
  query: string;
  setQuery: (value: string) => void;
  tab: PosCatalogueTab;
  setTab: (value: PosCatalogueTab) => void;
  cartOpen: boolean;
  setCartOpen: (value: boolean) => void;
  cartTriggerRef: React.RefObject<HTMLElement | null>;
  cartCount: number;
  cartTotal: string | null;
  setCartSummary: (count: number, total: string | null) => void;
};

const PosWorkspaceContext = React.createContext<PosWorkspaceValue | null>(null);

export function PosWorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [query, setQuery] = React.useState("");
  const [tab, setTab] = React.useState<PosCatalogueTab>("parts");
  const [cartOpen, setCartOpen] = React.useState(false);
  const cartTriggerRef = React.useRef<HTMLElement | null>(null);
  const [cartCount, setCartCount] = React.useState(0);
  const [cartTotal, setCartTotal] = React.useState<string | null>(null);

  const setCartSummary = React.useCallback((count: number, total: string | null) => {
    setCartCount(count);
    setCartTotal(total);
  }, []);

  const value = React.useMemo(
    () => ({
      query,
      setQuery,
      tab,
      setTab,
      cartOpen,
      setCartOpen,
      cartTriggerRef,
      cartCount,
      cartTotal,
      setCartSummary,
    }),
    [query, tab, cartOpen, cartCount, cartTotal, setCartSummary],
  );

  return <PosWorkspaceContext.Provider value={value}>{children}</PosWorkspaceContext.Provider>;
}

export function usePosWorkspace(): PosWorkspaceValue {
  const value = React.useContext(PosWorkspaceContext);
  if (!value) throw new Error("usePosWorkspace must be used inside PosWorkspaceProvider");
  return value;
}
