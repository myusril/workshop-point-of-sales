"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { messages } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  FilterBarContext,
  type FilterBarApi,
  type FilterMode,
  type FilterValue,
} from "./filter-context";

/** Text search applies after this idle window; Enter applies immediately. */
export const FILTER_DEBOUNCE_MS = 350;

type RegistryEntry = { defaultValue: FilterValue; alwaysInclude: boolean };

type ResetMode = "apply" | "reset";

/**
 * URL-driven filter toolbar. There is no submit button: selects, checkboxes
 * and valid dates apply immediately, text waits for the debounce (or Enter).
 * Reset clears every registered filter and the cursor while keeping the
 * params a page needs for scope (for example a report outlet or a tab view).
 */
export function IndexFilterBar({
  children,
  label = messages.filters.label,
  keepParams,
  resetLabel = messages.common.reset,
  className,
}: {
  children: ReactNode;
  label?: string;
  keepParams?: string[];
  resetLabel?: string;
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [values, setValues] = useState<Record<string, FilterValue>>({});
  const [pending, startTransition] = useTransition();

  const valuesRef = useRef(values);
  const registryRef = useRef(new Map<string, RegistryEntry>());
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const desiredRef = useRef(searchParams.toString());
  const ownTargetsRef = useRef<string[]>([]);
  const reissuedRef = useRef<string | null>(null);
  const mountedRef = useRef(false);
  const searchRef = useRef(searchParams.toString());
  const pathnameRef = useRef(pathname);
  const keepRef = useRef<string[]>(keepParams ?? []);

  useEffect(() => {
    searchRef.current = searchParams.toString();
    pathnameRef.current = pathname;
    keepRef.current = keepParams ?? [];
  });

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const buildHref = useCallback((next: Record<string, FilterValue>, mode: ResetMode) => {
    const current = new URLSearchParams(searchRef.current);
    const params = new URLSearchParams(mode === "reset" ? "" : searchRef.current);
    params.delete("cursor");
    // Params outside the filter controls (report outlet, stock view, or a
    // customer/vehicle scope) survive filter changes because the current
    // query is the starting point. Reset starts clean and keeps only the
    // explicitly required scope params.
    if (mode === "reset") {
      for (const key of keepRef.current) {
        const value = current.get(key);
        if (value !== null && value !== "") params.set(key, value);
      }
    }
    for (const name of registryRef.current.keys()) {
      if (mode === "reset" && keepRef.current.includes(name)) continue;
      params.delete(name);
    }
    for (const [name, value] of Object.entries(next)) {
      // Conditional fields lose their registration when a view/tab unmounts;
      // stale local values must not resurrect themselves in the URL.
      const entry = registryRef.current.get(name);
      if (!entry) continue;
      if (value === "" || value === false) continue;
      if (!entry.alwaysInclude && value === entry.defaultValue) continue;
      params.set(name, String(value));
    }
    const query = params.toString();
    return query ? `${pathnameRef.current}?${query}` : pathnameRef.current;
  }, []);

  const rememberOwnTarget = useCallback((search: string) => {
    const targets = ownTargetsRef.current.filter((target) => target !== search);
    targets.push(search);
    if (targets.length > 32) targets.splice(0, targets.length - 32);
    ownTargetsRef.current = targets;
  }, []);

  const hrefForSearch = useCallback((search: string) => {
    return search ? `${pathnameRef.current}?${search}` : pathnameRef.current;
  }, []);

  const navigate = useCallback(
    (href: string) => {
      const queryIndex = href.indexOf("?");
      const nextSearch = queryIndex === -1 ? "" : href.slice(queryIndex + 1);
      // Record intent even when the URL already looks right: a slower
      // in-flight response may still overwrite it, and the effect below
      // converges back to this desired search.
      desiredRef.current = nextSearch;
      if (nextSearch === searchRef.current) return;
      rememberOwnTarget(nextSearch);
      startTransition(() => {
        router.replace(href, { scroll: false });
      });
    },
    [rememberOwnTarget, router],
  );

  const apply = useCallback(
    (next: Record<string, FilterValue>, mode: ResetMode = "apply") => {
      navigate(buildHref(next, mode));
    },
    [buildHref, navigate],
  );

  const setValue = useCallback<FilterBarApi["setValue"]>(
    (name, value, mode: FilterMode = "immediate") => {
      const next = { ...valuesRef.current, [name]: value };
      valuesRef.current = next;
      setValues(next);
      if (mode === "debounced") {
        clearTimer();
        timerRef.current = setTimeout(() => {
          timerRef.current = null;
          apply(valuesRef.current);
        }, FILTER_DEBOUNCE_MS);
      } else {
        clearTimer();
        apply(next);
      }
    },
    [apply, clearTimer],
  );

  const flush = useCallback(() => {
    clearTimer();
    apply(valuesRef.current);
  }, [apply, clearTimer]);

  const reset = useCallback(() => {
    clearTimer();
    const next: Record<string, FilterValue> = {};
    for (const [name, entry] of registryRef.current) next[name] = entry.defaultValue;
    const current = new URLSearchParams(searchRef.current);
    for (const name of keepRef.current) {
      const value = current.get(name);
      // Keep an explicit scope only when the URL actually carries it; an
      // absent report outlet means "active outlet", not the field's first
      // option ("all").
      if (value !== null && value !== "") next[name] = value;
      else delete next[name];
    }
    valuesRef.current = next;
    setValues(next);
    apply(next, "reset");
    const form = formRef.current;
    const firstControl = form?.querySelector<HTMLElement>(
      'input:not([type="hidden"]), [data-slot="select-trigger"], [data-slot="checkbox"]',
    );
    firstControl?.focus({ preventScroll: true });
  }, [apply, clearTimer]);

  const register = useCallback<FilterBarApi["register"]>((name, defaultValue, options) => {
    registryRef.current.set(name, {
      defaultValue,
      alwaysInclude: options?.alwaysInclude ?? false,
    });
    return () => {
      const entry = registryRef.current.get(name);
      if (entry && entry.defaultValue === defaultValue) registryRef.current.delete(name);
    };
  }, []);

  /** Replaces edited values with the URL's filter params (tabs, links, history). */
  const syncFromUrl = useCallback(
    (search: string) => {
      clearTimer();
      const params = new URLSearchParams(search);
      const next: Record<string, FilterValue> = {};
      for (const name of registryRef.current.keys()) {
        const value = params.get(name);
        if (value !== null) next[name] = value;
      }
      valuesRef.current = next;
      setValues(next);
    },
    [clearTimer],
  );

  // Converge to the latest intended search. If a slower response from an
  // earlier request lands after a newer intent (for example clearing a search
  // while it is still in flight), re-issue the desired URL instead of syncing
  // the fields to the stale one. Everything else is an external navigation.
  useEffect(() => {
    const current = searchParams.toString();
    const desired = desiredRef.current;
    if (current === desired) {
      reissuedRef.current = null;
      return;
    }
    if (ownTargetsRef.current.includes(current)) {
      const key = `${current}|${desired}`;
      if (reissuedRef.current !== key) {
        reissuedRef.current = key;
        const href = hrefForSearch(desired);
        startTransition(() => {
          router.replace(href, { scroll: false });
        });
      }
      return;
    }
    reissuedRef.current = null;
    desiredRef.current = current;
    syncFromUrl(current);
  }, [searchParams, pathname, syncFromUrl, router, hrefForSearch]);

  // Seed the controlled state once, after child fields have registered.
  // Without this, the first change would rebuild the URL from only that field
  // and drop filters that arrived on the initial link. Merge, never overwrite,
  // so an early keystroke survives; later searchParams changes are handled by
  // the convergence effect above.
  useEffect(() => {
    if (mountedRef.current) return;
    mountedRef.current = true;
    const params = new URLSearchParams(searchRef.current);
    const merged: Record<string, FilterValue> = { ...valuesRef.current };
    for (const name of registryRef.current.keys()) {
      if (merged[name] !== undefined) continue;
      const value = params.get(name);
      if (value !== null) merged[name] = value;
    }
    valuesRef.current = merged;
    setValues(merged);
  }, []);

  // Browser history always wins over any pending intent.
  useEffect(() => {
    const sync = () => {
      const search = window.location.search.replace(/^\?/, "");
      desiredRef.current = search;
      ownTargetsRef.current = [];
      reissuedRef.current = null;
      syncFromUrl(search);
    };
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, [syncFromUrl]);

  useEffect(() => () => clearTimer(), [clearTimer]);

  const api = useMemo<FilterBarApi>(
    () => ({ values, setValue, flush, reset, register, pending }),
    [values, setValue, flush, reset, register, pending],
  );

  return (
    <FilterBarContext.Provider value={api}>
      <form
        ref={formRef}
        role="search"
        aria-label={label}
        aria-busy={pending || undefined}
        data-slot="index-filter-bar"
        className={cn("min-w-0 p-3", className)}
        onSubmit={(event) => {
          event.preventDefault();
          flush();
        }}
      >
        <div data-slot="index-filter-toolbar" className="flex min-w-0 items-start gap-3">
          <div
            data-slot="index-filter-fields"
            className="flex min-w-0 flex-1 flex-wrap items-start gap-3"
          >
            {children}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="lg"
            data-filter-action="reset"
            className="mt-5 h-10 shrink-0"
            onClick={reset}
          >
            <RotateCcw className="size-4" aria-hidden />
            {resetLabel}
          </Button>
        </div>
      </form>
    </FilterBarContext.Provider>
  );
}
