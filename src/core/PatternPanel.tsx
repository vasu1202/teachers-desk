import { DocumentCanvas } from "./DocumentCanvas";
import { readCanvas } from "./documentCanvas";
import { useRef, useState } from "react";
import { ChevronDown, ChevronUp, FileUp, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ACCEPTED_FILE_EXTENSIONS, extractTextFromFile } from "./extractFile";
import type { Language, Workspace } from "./types/workspace";
import { useLanguage } from "./LanguageProvider";
import { useJobs } from "./JobsProvider";

export function PatternPanel({
  workspace,
  featureId,
  language,
  pattern,
  onPatternChange,
  onUseAsSource,
}: {
  workspace: Workspace;
  featureId: string;
  language: Language;
  pattern: string;
  onPatternChange: (value: string) => void;
  onUseAsSource?: (value: string) => void;
}) {
  const { t } = useLanguage();
  const { runJob } = useJobs();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const patterns = workspace.patterns.filter(
    (item) => item.featureId === featureId || item.featureId === "all",
  );

  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const text = await runJob(`Sample: ${file.name}`, (signal) =>
        extractTextFromFile(file, ({ message }) => setProgress(message), language, signal),
      );
      onPatternChange(text);
      setSelected("");
      setOpen(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "This sample could not be read.");
    } finally {
      setBusy(false);
      setProgress("");
    }
  }

  function savePattern() {
    if (!pattern.trim()) return;
    const firstLine = pattern.trim().split("\n")[0]?.trim() || "Reusable pattern";
    workspace.savePattern({
      id: crypto.randomUUID(),
      title: firstLine.slice(0, 80),
      featureId,
      language,
      content: pattern,
      updatedAt: new Date().toISOString(),
    });
  }

  return (
    <section className="pattern-panel no-print">
      <Button
        variant="ghost"
        className="w-full justify-between px-0"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span className="text-left">
          <span className="block text-sm font-medium">
            {t("Follow a Sample / Pattern (Optional)")}
          </span>
          <span className="mt-1 block text-xs font-normal text-muted-foreground">
            Reuse your required headings and layout.
          </span>
        </span>
        {open ? <ChevronUp /> : <ChevronDown />}
      </Button>
      {featureId !== "wpm-dictation" && <DocumentCanvas pattern={pattern} onChange={onPatternChange} />}
      {open && (
        <div className="space-y-4 border-t pt-4">
          {patterns.length > 0 && (
            <label className="field-label">
              {t("Saved reusable patterns")}
              <select
                className="field"
                value={selected}
                onChange={(event) => {
                  setSelected(event.target.value);
                  const saved = patterns.find((item) => item.id === event.target.value);
                  if (saved) onPatternChange(saved.content);
                }}
              >
                <option value="">{t("Choose a saved pattern")}</option>
                {patterns.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="field-label">
            {t("Editable sample text")}
            <textarea
              className="field min-h-36 resize-y"
              value={readCanvas(pattern) ? "" : pattern}
              onChange={(event) => onPatternChange(event.target.value)}
              placeholder="Paste the required format here. Its headings will guide your output."
            />
          </label>
          <input
            ref={fileRef}
            className="hidden"
            type="file"
            accept={ACCEPTED_FILE_EXTENSIONS}
            aria-label="Upload sample or pattern"
            onChange={(event) => {
              void upload(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          {busy && <p className="text-xs text-muted-foreground">{progress || "Preparing OCR…"}</p>}
          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
            >
              <FileUp />
              {busy ? "Extracting…" : "Upload sample"}
            </Button>
            <Button variant="outline" size="sm" disabled={!pattern.trim()} onClick={savePattern}>
              <Save />
              {t("Save as reusable")}
            </Button>
            {onUseAsSource && (
              <Button
                variant="outline"
                size="sm"
                disabled={!pattern.trim()}
                onClick={() => onUseAsSource(pattern)}
              >
                Dictate this pattern
              </Button>
            )}
            {selected && (
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive"
                onClick={() => {
                  workspace.deletePattern(selected);
                  setSelected("");
                }}
              >
                <Trash2 />
                Delete saved pattern
              </Button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
