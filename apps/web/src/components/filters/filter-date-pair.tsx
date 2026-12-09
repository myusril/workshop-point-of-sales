import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { FilterField } from "./filter-field";

export function FilterDatePair({
  fromId,
  toId,
  fromName,
  toName,
  fromLabel,
  toLabel,
  from,
  to,
  required = false,
  className,
}: {
  fromId: string;
  toId: string;
  fromName: string;
  toName: string;
  fromLabel: string;
  toLabel: string;
  from: string;
  to: string;
  required?: boolean;
  className?: string;
}) {
  return (
    <div
      data-slot="filter-date-pair"
      className={cn("grid min-w-0 grid-cols-1 gap-3 md:col-span-2 sm:grid-cols-2", className)}
    >
      <FilterField id={fromId} label={fromLabel}>
        <Input
          id={fromId}
          name={fromName}
          type="date"
          defaultValue={from}
          required={required}
          className="h-10"
        />
      </FilterField>
      <FilterField id={toId} label={toLabel}>
        <Input
          id={toId}
          name={toName}
          type="date"
          defaultValue={to}
          required={required}
          className="h-10"
        />
      </FilterField>
    </div>
  );
}
