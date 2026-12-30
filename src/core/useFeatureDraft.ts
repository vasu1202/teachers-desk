import { useEffect, useRef, useState } from "react";
import type { Workspace } from "./types/workspace";

export function useFeatureDraft<T>(
  workspace: Workspace,
  featureId: string,
  initialValue: T,
  recover = true,
): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [value, setValue] = useState<T>(initialValue);
  const recovered = useRef(false);
  const skipNextSave = useRef(true);

  useEffect(() => {
    if (!workspace.ready || recovered.current) return;
    const draft = workspace.drafts[featureId];
    if (recover && draft) setValue(draft.payload as T);
    recovered.current = true;
    skipNextSave.current = true;
  }, [workspace.ready, featureId, recover]);

  useEffect(() => {
    if (!workspace.ready || !recovered.current) return;
    if (skipNextSave.current) {
      skipNextSave.current = false;
      return;
    }
    workspace.saveDraft(featureId, value);
  }, [value, workspace.ready, featureId]);

  return [value, setValue];
}
