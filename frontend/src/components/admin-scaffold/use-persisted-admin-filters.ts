"use client";

import { useEffect, useMemo, useState } from "react";

function safeParse<T>(value: string | null): T | null {
  if (!value) return null;

  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

export function usePersistedAdminFilters<T extends Record<string, unknown>>(
  storageKey: string,
  defaults: T,
) {
  const [filters, setFilters] = useState<T>(() => {
    if (typeof window === "undefined") {
      return defaults;
    }

    const parsed = safeParse<T>(window.localStorage.getItem(storageKey));
    return parsed ? { ...defaults, ...parsed } : defaults;
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(storageKey, JSON.stringify(filters));
  }, [storageKey, filters]);

  const reset = useMemo(
    () => () => {
      setFilters(defaults);
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(storageKey);
      }
    },
    [defaults, storageKey],
  );

  return {
    filters,
    setFilters,
    hydrated: true,
    reset,
  };
}
