"use client";

import { useEffect } from "react";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useFilterBar, useFilterValue } from "./filter-context";
import { FilterField } from "./filter-field";

export type FilterSelectOption = { value: string; label: string };

export function FilterSelectField({
  id,
  name,
  label,
  value,
  defaultValue,
  placeholder,
  options,
  alwaysInclude = false,
  className,
}: {
  id: string;
  name: string;
  label: string;
  value: string;
  /** Neutral value restored by Reset and omitted from the URL. Defaults to the first option. */
  defaultValue?: string;
  placeholder?: string;
  options: FilterSelectOption[];
  /** Keep the param in the URL even when it equals the neutral value (report outlet). */
  alwaysInclude?: boolean;
  className?: string;
}) {
  const { register, setValue } = useFilterBar();
  const neutral = defaultValue ?? options[0]?.value ?? "";
  const current = useFilterValue(name, value);

  useEffect(
    () => register(name, neutral, { alwaysInclude }),
    [register, name, neutral, alwaysInclude],
  );

  return (
    <FilterField id={id} label={label} className={cn("basis-40 grow", className)}>
      <Select
        name={name}
        value={current}
        onValueChange={(next) => setValue(name, next, "immediate")}
      >
        <SelectTrigger id={id} className="h-10 w-full data-[size=default]:h-10">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FilterField>
  );
}
