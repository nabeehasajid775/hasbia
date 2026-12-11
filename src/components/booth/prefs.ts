"use client";

import { useEffect, useState } from "react";

/** useState that remembers its value in localStorage. Only use in client-only components. */
export function usePref<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = window.localStorage.getItem(`hasbia:${key}`);
      return raw === null ? initial : (JSON.parse(raw) as T);
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      window.localStorage.setItem(`hasbia:${key}`, JSON.stringify(value));
    } catch {
      // private mode or full storage: preferences just won't stick
    }
  }, [key, value]);
  return [value, setValue] as const;
}
