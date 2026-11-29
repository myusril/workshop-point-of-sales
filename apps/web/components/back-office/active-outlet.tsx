import type { OutletSummary } from "@workshop-pos/contracts";
import { Store } from "lucide-react";
import type { ReactNode } from "react";

import { EmptyState } from "./state-block";

/**
 * Resolves the outlet the server marked active for this session. The active id
 * is the only display authority: a null or unassigned id resolves to `null` so
 * a page never falls back to the first assigned outlet.
 */
export function resolveActiveOutlet(
  outlets: readonly OutletSummary[],
  activeOutletId: string | null,
): OutletSummary | null {
  if (!activeOutletId) return null;
  return outlets.find((outlet) => outlet.id === activeOutletId) ?? null;
}

interface OutletUnavailableStateProps {
  title?: string;
  children?: ReactNode;
  actions?: ReactNode;
}

/**
 * Explicit unavailable active outlet. It replaces scoped page content instead
 * of rendering another outlet's rows or an empty table that could pass for a
 * true zero. Recovery is the explicit switch control in the shell.
 */
export function OutletUnavailableState({
  title = "Outlet aktif tidak tersedia.",
  children,
  actions,
}: OutletUnavailableStateProps) {
  return (
    <EmptyState tone="warning" icon={<Store className="size-4" />} title={title} actions={actions}>
      {children ?? (
        <p>
          Pilih outlet aktif dari kontrol outlet di menu samping untuk melanjutkan. Tidak ada data
          outlet yang ditampilkan sampai outlet dipilih.
        </p>
      )}
    </EmptyState>
  );
}
