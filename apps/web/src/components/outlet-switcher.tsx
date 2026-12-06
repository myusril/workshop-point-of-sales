"use client";

import { useId } from "react";
import { usePathname } from "next/navigation";
import { ArrowRight, Building, Check } from "lucide-react";
import type { OutletSummary } from "@workshop/contracts";
import { selectOutlet } from "@/app/(backoffice)/actions";
import { messages } from "@/lib/messages";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";

type OutletSwitcherProps = {
  outlets: OutletSummary[];
  activeOutletId: string | null;
  isOwner: boolean;
};

const staticDestinations = [
  "/dashboard",
  "/customers",
  "/inventory",
  "/import",
  "/settings/outlets",
  "/settings/staff",
  "/settings/mechanics",
];

function destinationFor(pathname: string): string {
  if (pathname.startsWith("/customers/")) return "/customers";
  return staticDestinations.includes(pathname) ? pathname : "/dashboard";
}

export function OutletSwitcher({ outlets, activeOutletId, isOwner }: OutletSwitcherProps) {
  const pathname = usePathname();
  const hintId = useId();
  const selectId = useId();
  const activeOutlet = outlets.find((outlet) => outlet.id === activeOutletId) ?? outlets[0] ?? null;
  const hint = isOwner ? messages.shell.ownerOutletHint : messages.shell.staffOutletHint;

  return (
    <section aria-labelledby={`${hintId}-label`} className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p
          id={`${hintId}-label`}
          className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
        >
          {messages.shell.activeOutlet}
        </p>
        <span className="text-[11px] font-medium text-muted-foreground">
          {isOwner ? messages.roles.owner : messages.roles.staff}
        </span>
      </div>

      {outlets.length === 0 ? (
        <div className="rounded-lg border border-dashed bg-muted/40 p-3">
          <p className="text-sm font-medium">{messages.shell.noOutlet}</p>
          <p className="mt-1 text-xs text-muted-foreground">{messages.shell.noOutletHint}</p>
        </div>
      ) : outlets.length === 1 && activeOutlet ? (
        <div className="flex items-start gap-2.5 rounded-lg border bg-muted/40 p-3">
          <Building className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{activeOutlet.name}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              <span className="tabular-nums">{activeOutlet.code}</span> · {hint}
            </p>
          </div>
          <Check className="ml-auto mt-0.5 size-4 shrink-0 text-success" aria-hidden />
        </div>
      ) : (
        <form action={selectOutlet} className="space-y-1.5">
          <input type="hidden" name="next" value={destinationFor(pathname)} />
          <label htmlFor={selectId} className="sr-only">
            {messages.shell.switchOutlet}
          </label>
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <Select
                id={selectId}
                name="outletId"
                defaultValue={activeOutlet?.id ?? ""}
                aria-describedby={hintId}
              >
                {outlets.map((outlet) => (
                  <option key={outlet.id} value={outlet.id}>
                    {outlet.code} · {outlet.name}
                  </option>
                ))}
              </Select>
            </div>
            <Button
              type="submit"
              variant="outline"
              size="icon"
              className="shrink-0"
              aria-label={messages.shell.switchOutlet}
              title={messages.shell.switchOutlet}
            >
              <ArrowRight className="size-4" aria-hidden />
            </Button>
          </div>
          <p id={hintId} className="text-xs text-muted-foreground">
            {hint}
          </p>
        </form>
      )}
    </section>
  );
}
