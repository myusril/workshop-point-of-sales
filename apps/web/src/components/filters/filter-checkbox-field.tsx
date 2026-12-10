"use client";

import { useEffect } from "react";
import { cn } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox";
import { useFilterBar, useFilterBoolean } from "./filter-context";

export function FilterCheckboxField({
  id,
  name,
  label,
  fieldLabel,
  value = "true",
  checked,
  defaultValue = false,
  className,
}: {
  id: string;
  name: string;
  label: string;
  fieldLabel: string;
  value?: string;
  checked: boolean;
  /** Neutral value restored by Reset and omitted from the URL. */
  defaultValue?: boolean;
  className?: string;
}) {
  const { register, setValue } = useFilterBar();
  const current = useFilterBoolean(name, checked);
  const groupId = `${id}-group`;

  useEffect(() => register(name, defaultValue), [register, name, defaultValue]);

  return (
    <div
      role="group"
      aria-labelledby={groupId}
      data-slot="filter-field"
      className={cn("min-w-0 basis-40 grow space-y-1.5", className)}
    >
      <span id={groupId} className="flex items-center text-sm leading-none font-medium">
        {fieldLabel}
      </span>
      <div data-slot="filter-checkbox-control" className="flex h-10 min-w-0 items-center">
        <label
          htmlFor={id}
          className="flex min-w-0 cursor-pointer items-center gap-2 text-sm font-normal select-none"
        >
          <Checkbox
            id={id}
            name={name}
            value={value}
            checked={current}
            onCheckedChange={(next) => setValue(name, next === true, "immediate")}
          />
          <span className="min-w-0">{label}</span>
        </label>
      </div>
    </div>
  );
}
