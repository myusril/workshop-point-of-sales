import type { ReportKind } from "@workshop-pos/contracts";

import { REPORT_LABELS } from "@/components/reports/report-labels";
import { ReportExportButton } from "@/components/reports/report-export";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface ReportFilterProps {
  kind: ReportKind;
  from: string;
  to: string;
  outletId: string;
  /** The one active outlet; the page never offers another scope. */
  outletName: string;
  /** Only Owner/Admin may export; the server enforces this too. */
  canExport: boolean;
}

const SINGLE_DATE_KINDS: readonly ReportKind[] = ["end-of-day", "stock-valuation"];

export function ReportFilter({
  kind,
  from,
  to,
  outletId,
  outletName,
  canExport,
}: ReportFilterProps) {
  const singleDate = SINGLE_DATE_KINDS.includes(kind);
  const valuation = kind === "stock-valuation";
  const dateFieldClass =
    "flex min-w-0 basis-full flex-col gap-2 sm:basis-[260px]";
  const exportFrom = singleDate ? (valuation ? to : from) : from;
  const exportTo = singleDate ? (valuation ? to : from) : to;

  return (
    <form className="bo-filterbar" method="get" action="/reports" aria-label="Filter laporan">
      <input type="hidden" name="report" value={kind} />

      {singleDate ? (
        <div className={dateFieldClass}>
          <label htmlFor="report-date">
            {valuation ? "Tanggal valuasi" : "Tanggal"}
          </label>
          <Input
            id="report-date"
            name={valuation ? "to" : "from"}
            type="date"
            defaultValue={valuation ? to : from}
            required
          />
        </div>
      ) : (
        <>
          <div className={dateFieldClass}>
            <label htmlFor="report-from">Dari tanggal</label>
            <Input id="report-from" name="from" type="date" defaultValue={from} required />
          </div>
          <div className={dateFieldClass}>
            <label htmlFor="report-to">Sampai tanggal</label>
            <Input id="report-to" name="to" type="date" defaultValue={to} required />
          </div>
        </>
      )}

      <div className="bo-filterbar__field">
        <span className="bo-field__label">Outlet aktif</span>
        <span className="bo-muted min-w-0 break-words" title={outletName}>
          {outletName}
        </span>
      </div>

      <div className="bo-filterbar__actions">
        <button type="submit" className={buttonVariants({ variant: "primary" })}>
          Tampilkan
        </button>
        {canExport ? (
          <ReportExportButton
            key={`${kind}:${exportFrom}:${exportTo}:${outletId}`}
            href={`/api/v1/export/reports/${kind}?from=${encodeURIComponent(exportFrom)}&to=${encodeURIComponent(exportTo)}&outletId=${encodeURIComponent(outletId)}`}
            outletName={outletName}
            reportLabel={REPORT_LABELS[kind]}
          />
        ) : null}
      </div>
    </form>
  );
}
