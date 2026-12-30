import { useEffect, useState } from "react";
export function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
export function writeLocal(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
export function useLocalState<T>(key: string, initial: T) {
  const [value, setValue] = useState(initial);
  const [ready, setReady] = useState(false);
  const [canPersist, setCanPersist] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      setValue(raw ? (JSON.parse(raw) as T) : initial);
      setCanPersist(true);
    } catch {
      setError(
        "Stored data could not be read. The original has been preserved; export a backup before changing it.",
      );
    }
    setReady(true);
  }, [key]);
  useEffect(() => {
    if (ready && canPersist && !writeLocal(key, value))
      setError("This device could not save changes. Export important work before leaving.");
  }, [key, value, ready, canPersist]);
  return [value, setValue, error] as const;
}
