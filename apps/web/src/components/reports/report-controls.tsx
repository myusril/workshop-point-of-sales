import type { ReactNode } from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import type { OutletSummary } from "@workshop/contracts";
import { apiErrorMessage } from "@/lib/api-errors";
import { messages } from "@/lib/messages";
import {
  FilterCheckboxField,
  FilterDatePair,
  FilterSelectField,
  IndexFilterBar,
} from "@/components/filters";
import { StatusAlert } from "@/components/status-alert";
import { Button } from "@/components/ui/button";

export function ReportFilterPanel({
  children,
  keepParams = [],
}: {
  children: ReactNode;
  keepParams?: string[];
}) {
  return (
    <IndexFilterBar label={messages.filters.reportLabel} keepParams={["outletId", ...keepParams]}>
      {children}
    </IndexFilterBar>
  );
}

export function ReportRangeFields({ from, to }: { from: string; to: string }) {
  return (
    <FilterDatePair
      fromId="report-from"
      toId="report-to"
      fromName="from"
      toName="to"
      fromLabel={messages.reports.common.from}
      toLabel={messages.reports.common.to}
      from={from}
      to={to}
      required
    />
  );
}

export function OwnerOutletField({ outlets, value }: { outlets: OutletSummary[]; value: string }) {
  return (
    <FilterSelectField
      id="report-outlet"
      name="outletId"
      label={messages.reports.common.outletLabel}
      value={value}
      alwaysInclude
      options={[
        { value: "all", label: messages.reports.common.consolidated },
        ...outlets.map((outlet) => ({
          value: outlet.id,
          label: `${outlet.code} · ${outlet.name}`,
        })),
      ]}
    />
  );
}

export function IncludeVoidField({ checked }: { checked: boolean }) {
  return (
    <FilterCheckboxField
      id="report-include-void"
      name="includeVoid"
      fieldLabel={messages.filters.options}
      label={messages.reports.common.includeVoid}
      checked={checked}
    />
  );
}

export function LowStockField({ checked }: { checked: boolean }) {
  return (
    <FilterCheckboxField
      id="report-low-stock"
      name="lowStock"
      fieldLabel={messages.filters.options}
      label={messages.reports.stock.lowStock}
      checked={checked}
    />
  );
}

export function ExportLink({ href, hint }: { href: string; hint?: string }) {
  return (
    <div className="flex max-w-sm flex-col items-start gap-1 sm:items-end">
      <Button asChild variant="outline">
        <a href={href} download>
          <Download className="size-4" aria-hidden />
          {messages.reports.common.export}
        </a>
      </Button>
      <p className="text-xs text-muted-foreground sm:text-right">
        {hint ?? messages.reports.common.exportHint}
      </p>
    </div>
  );
}

/** CSS-only share bar; amounts stay decimal strings, the width is visual only. */
export function ShareBar({
  amount,
  total,
  label,
}: {
  amount: string;
  total: string;
  label: string;
}) {
  const numericAmount = Number(amount);
  const numericTotal = Number(total);
  const percent =
    Number.isFinite(numericAmount) && Number.isFinite(numericTotal) && numericTotal > 0
      ? Math.max(0, Math.min(100, (numericAmount / numericTotal) * 100))
      : 0;
  return (
    <div className="flex items-center gap-2">
      <div
        role="img"
        aria-label={`${label}: ${percent.toFixed(1)}%`}
        className="h-2 w-24 overflow-hidden rounded-full bg-muted"
      >
        <div
          className="h-full rounded-full bg-accent-foreground"
          style={{ width: `${percent}%` }}
        />
      </div>
      <span className="w-12 text-right text-xs tabular-nums text-muted-foreground">
        {percent.toFixed(1)}%
      </span>
    </div>
  );
}

export function ReportError({ code, retryHref }: { code: string; retryHref?: string }) {
  return (
    <StatusAlert tone="error" title={messages.errors.dashboardTitle}>
      <p>{apiErrorMessage(code)}</p>
      {retryHref ? (
        <Button asChild variant="outline" size="sm" className="mt-2">
          <Link href={retryHref}>{messages.reports.common.retry}</Link>
        </Button>
      ) : null}
    </StatusAlert>
  );
}
