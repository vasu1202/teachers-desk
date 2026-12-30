import { useEffect, useState } from "react";
import { Check, Save } from "lucide-react";
import { useLanguage } from "./LanguageProvider";
import { Button } from "@/components/ui/button";
import type { ConsumeResult, Language, NewOutput, Workspace, WorkStatus } from "./types/workspace";

export function SaveWork({
  workspace,
  featureId,
  language,
  content,
  defaultTitle,
  onSaved,
  beforeSave,
  onFailed,
}: {
  workspace: Workspace;
  featureId: string;
  language: Language;
  content: string;
  defaultTitle: string;
  onSaved?: () => void;
  beforeSave?: () => Promise<ConsumeResult>;
  onFailed?: () => void;
}) {
  const { t } = useLanguage();
  const [title, setTitle] = useState(defaultTitle);
  const [status, setStatus] = useState<WorkStatus>("in_progress");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setSaved(false);
  }, [content, title, status]);

  async function save() {
    if (beforeSave) {
      const allowance = await beforeSave();
      if (!allowance.ok) {
        onFailed?.();
        return;
      }
    }
    const output: NewOutput = { title: title.trim(), featureId, language, content, status };
    workspace.saveOutput(output);
    setSaved(true);
    onSaved?.();
  }

  return (
    <div className="save-work no-print">
      <label className="field-label">
        {t("Custom title")}
        <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <Button disabled={!title.trim() || !content.trim() || saved} onClick={() => void save()}>
        {saved ? <Check /> : <Save />}
        {t(saved ? "Saved to My Work" : "Save to My Work")}
      </Button>
    </div>
  );
}
