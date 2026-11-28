import { createContext, useCallback, useContext, useRef, useState, type SetStateAction } from "react";

export const SessionScope = createContext("");

/** Save immediately, rather than waiting for an effect before navigation. */
export function useSessionState<T>(key: string, initial: T) {
  const scope = useContext(SessionScope);
  key = scope ? `${key}.${scope}` : key;
  const [state, setState] = useState<T>(() => {
    try {
      const saved = sessionStorage.getItem(key);
      return saved === null ? initial : JSON.parse(saved) as T;
    } catch { return initial; }
  });
  const current = useRef(state);
  const [storageFailed, setStorageFailed] = useState(false);
  const update = useCallback((value: SetStateAction<T>) => {
    const next = typeof value === "function"
      ? (value as (previous: T) => T)(current.current) : value;
    current.current = next;
    try {
      sessionStorage.setItem(key, JSON.stringify(next));
      setStorageFailed(false);
    } catch { setStorageFailed(true); }
    setState(next);
  }, [key]);
  return [state, update, storageFailed] as const;
}
