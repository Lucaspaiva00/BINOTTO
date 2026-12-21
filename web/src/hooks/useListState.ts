import { useCallback, useSyncExternalStore, type SetStateAction } from "react";

// Keep list state during in-app navigation only. Never persist customer searches on disk.
const values = new Map<string, unknown>();
const subscribers = new Set<() => void>();
function subscribe(listener: () => void) {
  subscribers.add(listener);
  return () => { subscribers.delete(listener); };
}
function notify() { subscribers.forEach(listener => listener()); }

export function clearListState(prefix = "") {
  for (const key of values.keys()) if (key.startsWith(prefix)) values.delete(key);
  notify();
}

export function useListState<T>(key: string, initial: T) {
  const value = useSyncExternalStore(subscribe, () => values.get(key)) as T | undefined;
  const setValue = useCallback((action: SetStateAction<T>) => {
    const current = (values.get(key) as T | undefined) ?? initial;
    values.set(key, typeof action === "function" ? (action as (old: T) => T)(current) : action);
    notify();
  }, [key, initial]);
  return [value ?? initial, setValue] as const;
}

const emptyFilters = {};
export function useListFilters<T extends object>(section: string) {
  const [filters, setFilters] = useListState<T>(section + ":filters", emptyFilters as T);
  const [page, setPage] = useListState(section + ":page", 1);
  return { filters, setFilters, page, setPage };
}
