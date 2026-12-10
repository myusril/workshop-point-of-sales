"use client";

import { createContext, useContext } from "react";

export type FilterValue = string | boolean;
export type FilterMode = "immediate" | "debounced";

export type FilterBarApi = {
  values: Record<string, FilterValue | undefined>;
  setValue: (name: string, value: FilterValue, mode?: FilterMode) => void;
  flush: () => void;
  reset: () => void;
  register: (
    name: string,
    defaultValue: FilterValue,
    options?: { alwaysInclude?: boolean },
  ) => () => void;
  pending: boolean;
};

export const FilterBarContext = createContext<FilterBarApi | null>(null);

export function useFilterBar(): FilterBarApi {
  const api = useContext(FilterBarContext);
  if (!api) throw new Error("Filter fields must be rendered inside IndexFilterBar.");
  return api;
}

/** Current controlled value for a field, falling back to the server-rendered value. */
export function useFilterValue(name: string, fallback: string): string {
  const { values } = useFilterBar();
  const value = values[name];
  return typeof value === "string" ? value : fallback;
}

/** Boolean variant for checkbox filters. */
export function useFilterBoolean(name: string, fallback: boolean): boolean {
  const { values } = useFilterBar();
  const value = values[name];
  return typeof value === "boolean" ? value : fallback;
}
