"use client";

import { useEffect } from "react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { useFilterBar, useFilterValue } from "./filter-context";
import { FilterField } from "./filter-field";

export function FilterSearchField({
  id,
  name,
  label,
  value,
  defaultValue = "",
  placeholder,
  hint,
  hintId,
  maxLength = 120,
  className,
}: {
  id: string;
  name: string;
  label: string;
  value: string;
  /** Neutral value restored by Reset and omitted from the URL. */
  defaultValue?: string;
  placeholder?: string;
  hint?: string;
  hintId?: string;
  maxLength?: number;
  className?: string;
}) {
  const { register, setValue, flush } = useFilterBar();
  const current = useFilterValue(name, value);

  useEffect(() => register(name, defaultValue), [register, name, defaultValue]);

  return (
    <FilterField
      id={id}
      label={label}
      hint={hint}
      hintId={hintId}
      className={cn("basis-56 grow-2", className)}
    >
      <Input
        id={id}
        name={name}
        type="search"
        value={current}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-describedby={hint ? hintId : undefined}
        className="h-10"
        onChange={(event) => setValue(name, event.target.value, "debounced")}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            flush();
          }
        }}
      />
    </FilterField>
  );
}
