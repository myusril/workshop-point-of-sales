import type { ReactNode } from "react";
import Link from "next/link";
import { Download, RotateCcw, Search } from "lucide-react";
import type { OutletSummary } from "@workshop/contracts";
import { apiErrorMessage } from "@/lib/api-errors";
import { messages } from "@/lib/messages";
import { StatusAlert } from "@/components/status-alert";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function ReportFilterPanel({ children }: { children: ReactNode }) {
  return (
    <Card className="p-3">
      <form
        method="get"
        className="grid gap-3 md:grid-cols-2 xl:grid-cols-[repeat(auto-fit,minmax(180px,1fr))]"
      >
        {children}
      </form>
    </Card>
  );
}

export function ReportRangeFields({ from, to }: { from: string; to: string }) {
  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor="report-from">{messages.reports.common.from}</Label>
        <Input id="report-from" name="from" type="date" defaultValue={from} required />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="report-to">{messages.reports.common.to}</Label>
        <Input id="report-to" name="to" type="date" defaultValue={to} required />
      </div>
    </>
  );
}

export function OwnerOutletField({ outlets, value }: { outlets: OutletSummary[]; value: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor="report-outlet">{messages.reports.common.outletLabel}</Label>
      <Select name="outletId" defaultValue={value}>
        <SelectTrigger id="report-outlet" className="h-10 w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{messages.reports.common.consolidated}</SelectItem>
          {outlets.map((outlet) => (
            <SelectItem key={outlet.id} value={outlet.id}>
              {outlet.code} · {outlet.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function IncludeVoidField({ checked }: { checked: boolean }) {
  return (
    <div className="flex min-h-11 items-center gap-2 self-end text-sm">
      <Checkbox id="report-include-void" name="includeVoid" value="true" defaultChecked={checked} />
      <Label htmlFor="report-include-void" className="font-normal">
        {messages.reports.common.includeVoid}
      </Label>
    </div>
  );
}

export function LowStockField({ checked }: { checked: boolean }) {
  return (
    <div className="flex min-h-11 items-center gap-2 self-end text-sm">
      <Checkbox id="report-low-stock" name="lowStock" value="true" defaultChecked={checked} />
      <Label htmlFor="report-low-stock" className="font-normal">
        {messages.reports.stock.lowStock}
      </Label>
    </div>
  );
}

export function FilterActions({ resetHref, filtered }: { resetHref: string; filtered: boolean }) {
  return (
    <div className="flex min-w-0 flex-wrap items-end gap-2">
      <Button type="submit" variant="outline">
        <Search className="size-4" aria-hidden />
        {messages.reports.common.apply}
      </Button>
      {filtered ? (
        <Button asChild type="button" variant="ghost">
          <Link href={resetHref}>
            <RotateCcw className="size-4" aria-hidden />
            {messages.reports.common.reset}
          </Link>
        </Button>
      ) : null}
    </div>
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

export function ReportKpiGrid({ children }: { children: ReactNode }) {
  return <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">{children}</div>;
}

export function ReportKpi({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardHeader className="gap-1 p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <CardTitle className="text-xl tabular-nums">{value}</CardTitle>
      </CardHeader>
    </Card>
  );
}

export function ReportSummary({ children }: { children: ReactNode }) {
  return (
    <Card className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 text-sm">
      {children}
    </Card>
  );
}

export function ReportSummaryItem({ label, value }: { label: string; value: string }) {
  return (
    <p>
      <span className="text-muted-foreground">{label}: </span>
      <span className="font-medium tabular-nums">{value}</span>
    </p>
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
