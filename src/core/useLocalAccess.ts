import { useEffect, useRef, useState } from "react";
import { FREE_FEATURE_IDS } from "@/app/config";
import { FREE_USES_PER_TOOL } from "./accessRules";
import { readLocal, writeLocal } from "./localState";
import type { ConsumeResult } from "./types/workspace";
export const LOCAL_USES_KEY = "bed_desk_free_usage";
export function consumeLocalCounter(
  counters: Record<string, number>,
  featureId: string,
): { counters: Record<string, number>; result: ConsumeResult } {
  if (FREE_FEATURE_IDS.has(featureId)) return { counters, result: { ok: true } };
  const remaining = counters[featureId] ?? FREE_USES_PER_TOOL;
  if (remaining <= 0)
    return {
      counters,
      result: {
        ok: false,
        message: "Your 2 free uses are finished. Saved work remains available.",
      },
    };
  return { counters: { ...counters, [featureId]: remaining - 1 }, result: { ok: true } };
}
export function useLocalAccess() {
  const [counters, setCounters] = useState<Record<string, number>>({});
  const ready = useRef(false);
  useEffect(() => {
    const value = readLocal<Record<string, number>>(LOCAL_USES_KEY, {});
    setCounters(value && typeof value === "object" ? value : {});
    ready.current = true;
  }, []);
  const consumeUse = async (featureId: string): Promise<ConsumeResult> => {
    if (!ready.current) return { ok: false, message: "Your workspace is still opening." };
    // Read immediately before each decrement to avoid resetting other tools' counters.
    const fresh = readLocal<Record<string, number>>(LOCAL_USES_KEY, counters);
    const result = consumeLocalCounter(fresh, featureId);
    if (result.result.ok && !writeLocal(LOCAL_USES_KEY, result.counters))
      return { ok: false, message: "Usage could not be saved on this device." };
    setCounters(result.counters);
    return result.result;
  };
  return {
    counters,
    consumeUse,
    remainingUses: (id: string) =>
      FREE_FEATURE_IDS.has(id) ? Infinity : (counters[id] ?? FREE_USES_PER_TOOL),
  };
}
