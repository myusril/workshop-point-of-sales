"use client";

import { useEffect } from "react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { useFilterBar, useFilterValue } from "./filter-context";
import { FilterField } from "./filter-field";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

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
  const { register, setValue } = useFilterBar();
  const fromValue = useFilterValue(fromName, from);
  const toValue = useFilterValue(toName, to);

  useEffect(() => {
    const unregisterFrom = register(fromName, "");
    const unregisterTo = register(toName, "");
    return () => {
      unregisterFrom();
      unregisterTo();
    };
  }, [register, fromName, toName]);

  return (
    <div
      data-slot="filter-date-pair"
      className={cn(
        "grid min-w-0 grow-2 basis-72 grid-cols-1 items-start gap-3 sm:grid-cols-2",
        className,
      )}
    >
      <FilterField id={fromId} label={fromLabel}>
        <Input
          id={fromId}
          name={fromName}
          type="date"
          value={fromValue}
          required={required}
          className="h-10"
          onChange={(event) => {
            const next = event.target.value;
            if (next === "" || ISO_DATE.test(next)) setValue(fromName, next, "immediate");
          }}
        />
      </FilterField>
      <FilterField id={toId} label={toLabel}>
        <Input
          id={toId}
          name={toName}
          type="date"
          value={toValue}
          required={required}
          className="h-10"
          onChange={(event) => {
            const next = event.target.value;
            if (next === "" || ISO_DATE.test(next)) setValue(toName, next, "immediate");
          }}
        />
      </FilterField>
    </div>
  );
}
