import { uniqueHistory } from "@/core/useWorkspace";
import { useMemo, useState } from "react";
import {
  BarChart3,
  CheckCircle2,
  Clock3,
  FileText,
  Headphones,
  Pencil,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { OutputActions } from "@/core/OutputActions";
import type { FeatureProps, GeneratedOutput, WorkStatus } from "@/core/types/workspace";
import { LANGUAGES } from "@/core/languages";
import { useLanguage } from "@/core/LanguageProvider";

const CATEGORIES = [
  { id: "all", label: "All", features: [] },
  { id: "lesson-plan", label: "Lesson Plans", features: ["lesson-plan"] },
  {
    id: "blueprint-builder",
    label: "Question Papers & Blueprints",
    features: ["blueprint-builder"],
  },
  { id: "wpm-dictation", label: "Dictated Records", features: ["wpm-dictation"] },
  { id: "reflective-diary", label: "Reflective Diaries", features: ["reflective-diary"] },
  { id: "presentation-studio", label: "Presentations", features: ["presentation-studio"] },
];

export default function CompletionHub(props: FeatureProps) {
  const { t } = useLanguage();
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState<"all" | WorkStatus>("all");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<GeneratedOutput | null>(null);
  const selected = CATEGORIES.find((item) => item.id === category);
  const outputs = uniqueHistory(props.workspace.outputs).filter(
    (output) =>
      (category === "all" || selected?.features.includes(output.featureId)) &&
      `${output.title} ${output.content}`.toLowerCase().includes(query.toLowerCase()),
  );

  function remove(output: GeneratedOutput) {
    if (!window.confirm(`Delete “${output.title}”? You can undo immediately afterwards.`)) return;
    props.workspace.deleteOutput(output.id);
    toast("Work deleted", {
      action: { label: "Undo", onClick: () => props.workspace.updateOutput(output) },
    });
  }

  function dictate(output: GeneratedOutput) {
    props.onNavigate("wpm-dictation", output);
  }

  return (
    <>
      <div className="eyebrow">YOUR WORK, ONE STEP AT A TIME</div>
      <h1 className="page-title mt-2">{t("My Work")}</h1>
      <p className="mt-2 text-muted-foreground">
        Your saved teaching work, in a simple searchable history.
      </p>
      <div
        className="mt-8 flex flex-wrap gap-1 border-b no-print"
        role="tablist"
        aria-label="Work categories"
      >
        {CATEGORIES.map((item) => {
          const count =
            item.id === "all"
              ? props.workspace.outputs.length
              : props.workspace.outputs.filter((output) => item.features.includes(output.featureId))
                  .length;
          return (
            <Button
              key={item.id}
              role="tab"
              aria-selected={category === item.id}
              variant="ghost"
              className={`tab-button ${category === item.id ? "selected" : ""}`}
              onClick={() => setCategory(item.id)}
            >
              {item.label}
              <span className="pill bg-muted text-muted-foreground">{count}</span>
            </Button>
          );
        })}
      </div>
      <div className="my-5 flex flex-wrap gap-3 no-print">
        <div className="search-box">
          <Search />
          <input
            className="field"
            aria-label="Search saved work"
            placeholder="Search your saved work…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>
      <div className="space-y-4">
        {outputs.map((output) => (
          <article key={output.id} className="work-card">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="pill bg-muted text-muted-foreground">
                  {LANGUAGES.find((item) => item.id === output.language)?.label}
                </span>
              </div>
              <h2 className="mt-3 font-serif text-xl">{output.title}</h2>
              <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                {output.content}
              </p>
              <p className="mt-2 text-[11px] text-muted-foreground">
                Updated{" "}
                {new Date(output.updatedAt).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 no-print">
              <OutputActions
                text={output.content}
                title={output.title}
                onDictate={
                  props.workspace.enabledFeatureIds.includes("wpm-dictation")
                    ? () => dictate(output)
                    : undefined
                }
              />
              <Button variant="outline" size="sm" onClick={() => setEditing({ ...output })}>
                <Pencil />
                Reopen / Edit
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive"
                onClick={() => remove(output)}
              >
                <Trash2 />
                Delete
              </Button>
            </div>
          </article>
        ))}
      </div>
      {!outputs.length && (
        <div className="empty-state">
          <FileText className="mx-auto mb-4 size-9 opacity-40" />
          <h2 className="font-serif text-xl text-foreground">No work in this view</h2>
          <p className="mt-2">Save from any teaching tool, or change your filters.</p>
        </div>
      )}

      <Dialog
        open={!!editing}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-auto sm:max-w-3xl no-print">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl">Reopen and edit</DialogTitle>
            <DialogDescription>Your changes update the existing saved item.</DialogDescription>
          </DialogHeader>
          {editing && (
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                props.workspace.updateOutput(editing);
                setEditing(null);
                toast.success("Saved work updated");
              }}
            >
              <label className="field-label">
                Custom title
                <input
                  className="field"
                  required
                  value={editing.title}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                />
              </label>
              <label className="field-label">
                Content
                <textarea
                  className="field document-text min-h-[420px]"
                  required
                  value={editing.content}
                  onChange={(e) => setEditing({ ...editing, content: e.target.value })}
                />
              </label>
              <Button type="submit" disabled={!editing.title.trim() || !editing.content.trim()}>
                Save changes
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
