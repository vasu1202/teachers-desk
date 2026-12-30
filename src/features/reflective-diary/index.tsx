import { diaryFields } from "@/core/diarySample";
import { readCanvas, renderCanvas } from "@/core/documentCanvas";
import { useEffect } from "react";
import { NotebookPen } from "lucide-react";
import { OutputActions } from "@/core/OutputActions";
import { PatternPanel } from "@/core/PatternPanel";
import { SaveWork } from "@/core/SaveWork";
import { followPattern } from "@/core/patterns";
import { useFeatureDraft } from "@/core/useFeatureDraft";
import type { FeatureProps, Language } from "@/core/types/workspace";
import { LANGUAGES, isLanguage, localize } from "@/core/languages";
import { useLanguage } from "@/core/LanguageProvider";

interface DiaryDraft {
  kind: string;
  date: string;
  title: string;
  language: Language;
  context: string;
  observations: string;
  reflection: string;
  next: string;
  pattern: string;
  entries?: Record<string, string>;
}

export default function Diary(props: FeatureProps) {
  const { language, t } = useLanguage();
  const [draft, setDraft] = useFeatureDraft<DiaryDraft>(props.workspace, "reflective-diary", {
    kind: "Reflective diary",
    date: "",
    title: props.source?.title ?? "",
    language: props.source?.language ?? language,
    context: "",
    observations: props.source?.content ?? "",
    reflection: "",
    next: "",
    pattern: "",
  });
  const update = <K extends keyof DiaryDraft>(key: K, value: DiaryDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  useEffect(() => {
    if (!draft.date) update("date", new Date().toLocaleDateString("en-CA"));
  }, [draft.date]);

  const ml = draft.language === "ml";
  const generated = ml
    ? `${draft.kind === "Reflective diary" ? "പ്രതിഫലന ഡയറി" : "നിരീക്ഷണ ഡയറി"}\n${draft.title}\nതീയതി: ${draft.date}\n\nക്ലാസ് / സാഹചര്യം\n${draft.context}\n\nനിരീക്ഷണങ്ങൾ\n${draft.observations}\n\nപ്രതിഫലനം\n${draft.reflection}\n\nഅടുത്ത നടപടികൾ\n${draft.next}`
    : `${draft.kind.toUpperCase()}\n${draft.title}\nDate: ${draft.date}\n\nCLASS / CONTEXT\n${draft.context}\n\nOBSERVATIONS\n${draft.observations}\n\nREFLECTION\n${draft.reflection}\n\nNEXT STEPS\n${draft.next}`;
  const regional = `${localize(draft.language, "Reflective diary")}\n${draft.title}\n${draft.date}\n\n${localize(draft.language, "Class / context")}\n${draft.context}\n\n${localize(draft.language, "Observations")}\n${draft.observations}\n\n${localize(draft.language, "Reflection")}\n${draft.reflection}\n\n${localize(draft.language, "Next steps")}\n${draft.next}`;
  const regularContent = followPattern(
    draft.pattern,
    draft.language === "en" || draft.language === "ml" ? generated : regional,
  );
  const sampleFields = readCanvas(draft.pattern)?.map((s) => s.heading) ?? diaryFields(draft.pattern);
  const entries = draft.entries ?? {};
  const content = draft.pattern.trim()
    ? `${draft.title || draft.kind}\n${draft.date}\n\n${sampleFields.map((heading) => `${heading}\n${entries[heading] ?? ""}`).join("\n\n")}`
    : regularContent;
  const fields = [
    {
      key: "context" as const,
      label: ml ? "ക്ലാസ് / സാഹചര്യം" : "Class / context",
      placeholder: "School, subject, standard and lesson topic",
    },
    {
      key: "observations" as const,
      label: ml ? "നിരീക്ഷണങ്ങൾ" : "What did you observe?",
      placeholder: "Student participation, teaching strategies, a surprising moment…",
    },
    {
      key: "reflection" as const,
      label: ml ? "പ്രതിഫലനം" : "What did you learn?",
      placeholder: "What worked well? What would you change?",
    },
    {
      key: "next" as const,
      label: ml ? "അടുത്ത നടപടികൾ" : "Next steps",
      placeholder: "One thing to try in your next class",
    },
  ];

  return (
    <>
      <div className="eyebrow">PAUSE. NOTICE. GROW.</div>
      <h1 className="page-title mt-2">{t("Reflective diary")}</h1>
      <p className="mt-2 text-muted-foreground">Small moments. Meaningful reflections.</p>
      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <section className="space-y-5 no-print">
          <div className="grid grid-cols-2 gap-4">
            <label className="field-label">
              {t("Entry type")}
              <select
                className="field"
                value={draft.kind}
                onChange={(e) => update("kind", e.target.value)}
              >
                <option value="Reflective diary">{t("Reflective diary")}</option>
                <option>Observation diary</option>
              </select>
            </label>
            <label className="field-label">
              {t("Date")}
              <input
                className="field"
                type="date"
                value={draft.date}
                onChange={(e) => update("date", e.target.value)}
              />
            </label>
          </div>
          <div className="grid grid-cols-[1fr_130px] gap-3">
            <label className="field-label">
              {t("Entry title")}
              <input
                className="field"
                placeholder="A moment from today's classroom"
                value={draft.title}
                onChange={(e) => update("title", e.target.value)}
              />
            </label>
            <label className="field-label">
              {t("Language")}
              <select
                className="field"
                value={draft.language}
                onChange={(e) => {
                  if (isLanguage(e.target.value)) update("language", e.target.value);
                }}
              >
                {LANGUAGES.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {draft.pattern.trim() ? <>
            <p className="text-xs text-muted-foreground">Fields from your sample · review the extracted headings before writing.</p>
            {!sampleFields.length && <p role="alert">No fields found. Add a heading followed by a colon in the sample text.</p>}
            {sampleFields.map((heading) => <label key={heading} className="field-label">{heading}<textarea className="field min-h-24" value={entries[heading] ?? ""} onChange={(e) => update("entries", { ...entries, [heading]: e.target.value })} /></label>)}
          </> : fields.map((field) => (
            <label key={field.key} className="field-label">
              {field.label}
              <textarea
                className="field min-h-24"
                placeholder={ml ? "ഇവിടെ എഴുതുക…" : field.placeholder}
                value={draft[field.key]}
                onChange={(e) => update(field.key, e.target.value)}
              />
            </label>
          ))}
          <PatternPanel
            workspace={props.workspace}
            featureId="reflective-diary"
            language={draft.language}
            pattern={draft.pattern}
            onPatternChange={(value) => update("pattern", value)}
          />
        </section>
        <section className="min-w-0">
          <div className="mb-5 flex items-center gap-2 text-sm text-muted-foreground no-print">
            <NotebookPen className="size-4" />
            Your diary entry
          </div>
          <div className="document-sheet">
            <pre className="document-text min-h-72">{content}</pre>
          </div>
          <div className="mt-4">
            <OutputActions
              text={content}
              title={draft.title || "Diary entry"}
              onDictate={() =>
                props.onNavigate("wpm-dictation", {
                  id: "current-diary",
                  title: draft.title || "Diary entry",
                  featureId: "reflective-diary",
                  language: draft.language,
                  content,
                  status: "in_progress",
                  createdAt: "",
                  updatedAt: "",
                  completedAt: null,
                })
              }
            />
            <SaveWork
              workspace={props.workspace}
              featureId="reflective-diary"
              language={draft.language}
              content={content}
              defaultTitle={draft.title ? `${draft.title} · ${draft.kind}` : "Untitled diary entry"}
            beforeSave={() => props.access.consumeUse("reflective-diary")}
            onFailed={props.access.openUpgrade}
            />
          </div>
        </section>
      </div>
    </>
  );
}
