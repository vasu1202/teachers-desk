import { STANDARDS } from "@/core/samples";
import { useState } from "react";
import { ClipboardList, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SourceInput, useDraftSource } from "@/core/SourceInput";
import { OutputActions } from "@/core/OutputActions";
import { FormattedText } from "@/core/FormattedText";
import { PageCanvasEditor } from "@/core/PageCanvasEditor";
import type { CanvasBox } from "@/core/pageCanvasLayout";
import { ResultDialog } from "@/core/ResultDialog";
import { PatternPanel } from "@/core/PatternPanel";
import { SaveWork } from "@/core/SaveWork";
import { followPattern } from "@/core/patterns";
import { useFeatureDraft } from "@/core/useFeatureDraft";
import type { FeatureProps } from "@/core/types/workspace";
import { createLessonPlan } from "./logic";
import { recentGeneration, rememberGeneration } from "@/core/generationHistory";
import { useJobs } from "@/core/JobsProvider";
import { useLanguage } from "@/core/LanguageProvider";

interface LessonSettings {
  standard: string;
  duration: number;
  subject: string;
  pattern: string;
  output: string;
  layout?: CanvasBox[];
}

export default function LessonPlan(props: FeatureProps) {
  const { runJob } = useJobs();
  const { t } = useLanguage();
  const state = useDraftSource(props, "lesson-plan");
  const [settings, setSettings] = useFeatureDraft<LessonSettings>(
    props.workspace,
    "lesson-plan-settings",
    { standard: "Class 8", duration: 40, subject: "Natural Science", pattern: "", output: "" },
  );
  const update = <K extends keyof LessonSettings>(key: K, value: LessonSettings[K]) =>
    setSettings((current) => ({ ...current, [key]: value }));

  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [view, setView] = useState<"page" | "formatted">("page");
  async function generate() {
    setBusy(true);
    setError("");
    try {
      const record = recentGeneration("lesson-plan", `${state.text}|${state.title}`);
      await runJob(`${state.title} · Lesson plan`, async (signal) => {
        const generated = createLessonPlan(
          state.text,
          state.title,
          settings.subject,
          settings.standard,
          settings.duration,
          state.language,
          settings.pattern,
          record.count,
        );
        if (signal.aborted) throw new Error("Generation cancelled");
        const allowance = await props.access.consumeUse("lesson-plan");
        if (!allowance.ok) {
          props.access.openUpgrade();
          return;
        }
        setSettings((current) => ({ ...current, output: generated, layout: [] }));
        setEditorOpen(true);
        rememberGeneration(record, [generated.slice(0, 500)]);
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Lesson could not be generated.");
    } finally {
      setBusy(false);
    }
  }

  const dictate = () =>
    props.onNavigate("wpm-dictation", {
      id: "current-lesson-plan",
      title: `${state.title} · Lesson plan`,
      language: state.language,
      featureId: "lesson-plan",
      content: settings.output,
      status: "in_progress",
      createdAt: "",
      updatedAt: "",
      completedAt: null,
    });

  return (
    <>
      <div className="eyebrow">MAKE ROOM FOR GOOD TEACHING</div>
      <h1 className="page-title mt-2">{t("Lesson plan drafter")}</h1>
      <p className="mt-2 text-muted-foreground">A considered starting point for your next class.</p>
      <div className="tool-layout">
        <section className="tool-settings space-y-5 no-print">
          <SourceInput workspace={props.workspace} state={state} />
          <label className="field-label">
            {t("Subject")}
            <input
              className="field"
              value={settings.subject}
              onChange={(e) => update("subject", e.target.value)}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="field-label">
              {t("Standard")}
              <select
                className="field"
                value={settings.standard}
                onChange={(e) => update("standard", e.target.value)}
              >
                {STANDARDS.map((standard) => (
                  <option key={standard}>{standard}</option>
                ))}
              </select>
            </label>
            <label className="field-label">
              {t("Duration (minutes)")}
              <input
                className="field"
                type="number"
                min={10}
                max={180}
                value={settings.duration}
                onChange={(e) => update("duration", Number(e.target.value))}
              />
            </label>
          </div>
          <PatternPanel
            workspace={props.workspace}
            featureId="lesson-plan"
            language={state.language}
            pattern={settings.pattern}
            onPatternChange={(value) => update("pattern", value)}
          />
          <Button
            className="w-full"
            disabled={
              busy ||
              !state.text.trim() ||
              !Number.isInteger(settings.duration) ||
              settings.duration < 10 ||
              settings.duration > 180
            }
            onClick={() => void generate()}
          >
            <Sparkles />
            {t("Draft lesson plan")} ·{" "}
            {props.access.hasActivePass
              ? "Pro"
              : `${props.access.remainingUses("lesson-plan")} free`}
          </Button>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <p className="text-xs leading-relaxed text-muted-foreground">
            Template-based draft · Adapt learning outcomes and activities to your learners.
          </p>
        </section>
        <section className="min-w-0">
          {settings.output ? (
            <>
              <Button variant="outline" className="result-card w-full" onClick={() => setEditorOpen(true)}><ClipboardList />{state.title} · Open lesson plan</Button>
              <ResultDialog open={editorOpen} onOpenChange={setEditorOpen} title={`${state.title} · Lesson plan`}>
              <OutputActions
                text={settings.output}
                title={`${state.title} - lesson plan`}
                onDictate={dictate}
                {...(view === "page" ? { printSelector: ".page-canvas-sheet" } : {})}
              />
              <SaveWork
                workspace={props.workspace}
                featureId="lesson-plan"
                language={state.language}
                content={settings.output}
                defaultTitle={`${state.title} · Lesson plan`}
              />
              <div className="mt-4 flex gap-2 no-print">
                <Button type="button" size="sm" variant={view === "page" ? "default" : "outline"} onClick={() => setView("page")}>
                  Movable page
                </Button>
                <Button type="button" size="sm" variant={view === "formatted" ? "default" : "outline"} onClick={() => setView("formatted")}>
                  Table preview
                </Button>
              </div>
              {view === "page" ? (
                <div className="mt-3">
                  <PageCanvasEditor
                    text={settings.output}
                    boxes={settings.layout}
                    onChange={(next) => setSettings((current) => ({ ...current, output: next.text, layout: next.boxes }))}
                    onTextChange={(value) => setSettings((current) => ({ ...current, output: value, layout: [] }))}
                    label={`Lesson plan editor · ${state.title}`}
                  />
                </div>
              ) : (
                <FormattedText text={settings.output} className="mt-4" />
              )}
              </ResultDialog>
            </>
          ) : (
            <div className="empty-state mt-10">
              <ClipboardList className="mx-auto mb-5 size-9 text-lilac-foreground" />
              <h2 className="font-serif text-2xl text-foreground">
                Your next lesson, taking shape
              </h2>
              <p className="mt-3">The lesson draft will appear here.</p>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
