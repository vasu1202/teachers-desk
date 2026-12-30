import { useState } from "react";
import { FileCheck2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SourceInput, useDraftSource } from "@/core/SourceInput";
import { OutputActions } from "@/core/OutputActions";
import { PageCanvasEditor } from "@/core/PageCanvasEditor";
import type { CanvasBox } from "@/core/pageCanvasLayout";
import { ResultDialog } from "@/core/ResultDialog";
import { PatternPanel } from "@/core/PatternPanel";
import { SaveWork } from "@/core/SaveWork";
import { recentGeneration, rememberGeneration } from "@/core/generationHistory";
import { useJobs } from "@/core/JobsProvider";
import { useLanguage } from "@/core/LanguageProvider";
import { useFeatureDraft } from "@/core/useFeatureDraft";
import type { FeatureProps } from "@/core/types/workspace";
import { paperSources } from "./batch";
import { createBlueprint, parseSampleStructure, type Blueprint } from "./logic";

interface AssessmentDraft {
  marks: number;
  duration: number;
  exam: string;
  pattern: string;
  result: Blueprint | null;
  paperLayout?: CanvasBox[];
  sets?: number;
  selectedIds?: string[];
  resourceEdits?: Record<string, string>;
  sourceMode?: "single" | "multiple";
  papers?: { title: string; language: FeatureProps["workspace"]["resources"][number]["language"]; result: Blueprint; layout?: CanvasBox[] }[];
}

export default function BlueprintBuilder(props: FeatureProps) {
  const { t } = useLanguage();
  const { runJob } = useJobs();
  const [busy, setBusy] = useState(false);
  const state = useDraftSource(props, "blueprint-builder");
  const [settings, setSettings] = useFeatureDraft<AssessmentDraft>(
    props.workspace,
    "blueprint-settings",
    {
      marks: 25,
      duration: 45,
      exam: "Achievement Test",
      pattern: "",
      result: null,
    },
  );
  const [tab, setTab] = useState("paper");
  const [error, setError] = useState("");
  const update = <K extends keyof AssessmentDraft>(key: K, value: AssessmentDraft[K]) =>
    setSettings((current) => ({ ...current, [key]: value }));
  const [paperIndex, setPaperIndex] = useState(0);
  const [editorOpen, setEditorOpen] = useState(false);
  const multiple = settings.sourceMode === "multiple";
  const papers = settings.papers ?? [];
  const currentPaper = papers[paperIndex];
  const result = currentPaper?.result ?? settings.result;
  const resultTitle = currentPaper?.title ?? state.title;
  const resultLanguage = currentPaper?.language ?? state.language;
  const selectedIds = multiple ? settings.selectedIds ?? [] : [];
  const resourceEdits = settings.resourceEdits ?? {};
  function editResult(key: "paper" | "key", value: string) {
    setSettings((current) => ({ ...current,
      result: current.papers?.length ? current.result : current.result ? { ...current.result, [key]: value } : null,
      ...(key === "paper" && !current.papers?.length ? { paperLayout: [] } : {}),
      ...(current.papers?.length ? { papers: current.papers.map((paper, index) => index === paperIndex ? { ...paper, result: { ...paper.result, [key]: value }, ...(key === "paper" ? { layout: [] } : {}) } : paper) } : {}),
    }));
  }
  function editPaperCanvas(next: { boxes: CanvasBox[]; text: string }) {
    setSettings((current) => ({
      ...current,
      result: current.papers?.length ? current.result : current.result ? { ...current.result, paper: next.text } : null,
      ...(!current.papers?.length ? { paperLayout: next.boxes } : {}),
      ...(current.papers?.length
        ? {
            papers: current.papers.map((paper, index) =>
              index === paperIndex ? { ...paper, result: { ...paper.result, paper: next.text }, layout: next.boxes } : paper,
            ),
          }
        : {}),
    }));
  }
  const currentPaperLayout = papers.length ? currentPaper?.layout : settings.paperLayout;

  async function generate() {
    try {
      if (multiple && !selectedIds.length) throw new Error("Select at least one resource.");
      if (
        !Number.isInteger(settings.duration) ||
        settings.duration < 1 ||
        settings.duration > 300
      ) {
        throw new Error("Duration must be a whole number from 1 to 300 minutes.");
      }
      const sources = paperSources(props.workspace.resources, selectedIds, resourceEdits, { id: state.selected, content: state.text, title: state.title, language: state.language });
      if (sources.some((source) => !source.content.trim())) throw new Error("Every selected resource needs notes before preparing its paper.");
      const sets = settings.sets ?? 1;
      const count = sources.length * sets;
      const sample = parseSampleStructure(settings.pattern);
      const resource = props.workspace.resources.find((item) => item.id === state.selected);
      if (
        sample?.subject &&
        !selectedIds.length && resource &&
        resource.subject.toLowerCase() !== sample.subject.toLowerCase()
      )
        throw new Error(
          `The sample requires ${sample.subject}, but the selected notes are ${resource.subject}. Select matching notes before generating.`,
        );
      for (const source of sources) {
        const selectedResource = props.workspace.resources.find((item) => item.id === source.id);
        if (sample?.subject && selectedResource && selectedResource.subject.toLowerCase() !== sample.subject.toLowerCase()) throw new Error(`The sample requires ${sample.subject}, but ${source.title} is ${selectedResource.subject}. Choose matching resources.`);
      }
      if (!props.access.hasActivePass && props.access.remainingUses("blueprint-builder") < count) {
        setError(
          `Choose no more than ${props.access.remainingUses("blueprint-builder")} papers. Each paper uses one free trial.`,
        );
        props.access.openUpgrade();
        return;
      }
      setBusy(true);
      const generatedSets: Blueprint[] = [];
      const prepared: NonNullable<AssessmentDraft["papers"]> = [];
      setPaperIndex(0);
      for (let index = 0; index < count; index++) {
        const source = sources[Math.floor(index / sets)];
        if (!source) throw new Error("Resource selection is unavailable.");
        const record = recentGeneration("blueprint-builder", `${source.content}|${source.title}`);
        const generated = await runJob(
          `${source.title} · Question paper set ${index % sets + 1}`,
          async (signal) => {
            const output = createBlueprint(
              source.content,
              source.title,
              settings.marks,
              settings.duration,
              settings.exam,
              source.language,
              settings.pattern,
              record.count + index,
              [
                ...record.stems,
                ...generatedSets.flatMap((set) => set.questions.map((question) => question.prompt)),
              ],
            );
            if (signal.aborted) throw new Error("Generation cancelled");
            const allowance = await props.access.consumeUse("blueprint-builder");
            if (!allowance.ok) throw new Error(allowance.message ?? "Free uses finished");
            props.workspace.saveOutput({
              title: `${source.title} · ${settings.exam} · Set ${record.count + index + 1}`,
              featureId: "blueprint-builder",
              language: source.language,
              status: "in_progress",
              content: `${output.paper}\n\n${output.key}\n\nBLUEPRINT\n${output.questions.map((question) => `${question.number} | ${question.topic} | ${question.objective} | ${question.type} | ${question.marks}`).join("\n")}\nTOTAL: ${output.total}`,
            });
            rememberGeneration(
              { ...record, count: record.count + index },
              output.questions.map((question) => question.prompt),
            );
            return output;
          },
        );
        generatedSets.push(generated);
        prepared.push({ title: `${source.title} · Set ${index % sets + 1}`, language: source.language, result: generated });
        setSettings((current) => ({ ...current, result: generated, papers: [...prepared] }));
      }
      setError("");
      setEditorOpen(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not generate this test.");
    } finally {
      setBusy(false);
    }
  }

  const topics = result
    ? Array.from(new Set(result.questions.map((q) => `${q.topic}|${q.objective}`)))
    : [];
  const blueprintText = result
    ? `3-WAY BLUEPRINT\n${resultTitle}\n\nTopic | Objective | MCQ | Short Answer | Essay | Total\n` +
      topics
        .map((topicKey) => {
          const [topic, objective] = topicKey.split("|");
          const questions = result.questions.filter(
            (q) => q.topic === topic && q.objective === objective,
          );
          return `${topic} | ${objective} | ${["MCQ", "Short Answer", "Essay"].map((type) => questions.filter((q) => q.type === type).reduce((sum, q) => sum + q.marks, 0)).join(" | ")} | ${questions.reduce((sum, q) => sum + q.marks, 0)}`;
        })
        .join("\n") +
      `\nTOTAL MARKS: ${result.total}`
    : "";
  const shown =
    tab === "paper" ? (result?.paper ?? "") : tab === "key" ? (result?.key ?? "") : blueprintText;
  const completeOutput = result ? `${blueprintText}\n\n${result.paper}\n\n${result.key}` : "";
  const dictate = () =>
    props.onNavigate("wpm-dictation", {
      id: "current-paper",
      title: resultTitle,
      language: resultLanguage,
      featureId: "blueprint-builder",
      content: shown,
      status: "in_progress",
      createdAt: "",
      updatedAt: "",
      completedAt: null,
    });

  return (
    <>
      <div className="eyebrow">ASSESS WITH INTENTION</div>
      <h1 className="page-title mt-2">{t("Test & blueprint")}</h1>
      <p className="mt-2 text-muted-foreground">From chapter notes to a balanced assessment.</p>
      <div className="tool-layout">
        <section className="tool-settings space-y-5 no-print">
          <div className="segmented grid grid-cols-2" role="group" aria-label="Paper sources">
            <Button variant={!multiple ? "default" : "ghost"} disabled={busy} onClick={() => update("sourceMode", "single")}>Single resource</Button>
            <Button variant={multiple ? "default" : "ghost"} disabled={busy} onClick={() => update("sourceMode", "multiple")}>Multiple resources</Button>
          </div>
          {!multiple && <SourceInput workspace={props.workspace} state={state} />}
          {multiple && <fieldset className="max-h-96 overflow-auto space-y-3 rounded-md border p-3">
            <legend className="px-1 text-sm font-medium">Multiple resources · one shared sample</legend>
            <p className="text-xs text-muted-foreground">Select chapters to prepare a separate paper for each, using one shared sample.</p>
            <Button variant="outline" size="sm" disabled={busy} onClick={() => update("selectedIds", props.workspace.resources.filter((item) => !item.sample).map((item) => item.id))}>Select all resources</Button>
            {props.workspace.resources.filter((item) => !item.sample).map((resource) => (
              <div key={resource.id} className="space-y-2">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={selectedIds.includes(resource.id)} disabled={busy}
                    onChange={(event) => update("selectedIds", event.target.checked ? [...selectedIds, resource.id] : selectedIds.filter((id) => id !== resource.id))} />
                  {resource.title}
                </label>
                {selectedIds.includes(resource.id) && <label className="field-label">
                  Edit resource · {resource.title}
                  <textarea className="field min-h-28" value={resourceEdits[resource.id] ?? resource.content} disabled={busy}
                    onChange={(event) => update("resourceEdits", { ...resourceEdits, [resource.id]: event.target.value })} />
                  <span className="text-xs text-muted-foreground">Edits apply to this preparation only; your saved original is unchanged.</span>
                </label>}
              </div>
            ))}
          </fieldset>}
          <label className="field-label">
            {t("Exam type")}
            <select
              className="field"
              value={settings.exam}
              onChange={(e) => update("exam", e.target.value)}
            >
              <option value="Achievement Test">{t("Achievement Test")}</option>
              <option value="Diagnostic Test">{t("Diagnostic Test")}</option>
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="field-label">
              {t("Total marks")}
              <input
                className="field"
                type="number"
                min={1}
                max={100}
                value={settings.marks}
                onChange={(e) => update("marks", Number(e.target.value))}
              />
            </label>
            <label className="field-label">
              {t("Duration (minutes)")}
              <input
                className="field"
                type="number"
                min={1}
                max={300}
                value={settings.duration}
                onChange={(e) => update("duration", Number(e.target.value))}
              />
            </label>
          </div>
          <PatternPanel
            workspace={props.workspace}
            featureId="blueprint-builder"
            language={state.language}
            pattern={settings.pattern}
            onPatternChange={(value) => update("pattern", value)}
          />
          {settings.pattern.trim() && (
            <p role="status" className="text-xs text-primary">
              Sample structure locked: its subject, class and section marks take precedence.
            </p>
          )}
          <label className="field-label">
            {t("Number of distinct sets")}
            <select
              className="field"
              value={settings.sets ?? 1}
              onChange={(event) => update("sets", Number(event.target.value))}
            >
              {[1, 2, 3, 4, 5].map((count) => (
                <option key={count} value={count}>
                  {count}
                </option>
              ))}
            </select>
          </label>
          <Button
            className="w-full"
            disabled={(multiple ? !selectedIds.length : !state.text.trim()) || busy}
            onClick={() => void generate()}
          >
            <Sparkles />
            {busy ? "Preparing papers…" : multiple ? `Generate ${selectedIds.length * (settings.sets ?? 1)} papers` : t("Generate assessment")} ·{" "}
            {props.access.hasActivePass
              ? "Pro"
              : `${props.access.remainingUses("blueprint-builder")} free`}
          </Button>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <p className="text-xs leading-relaxed text-muted-foreground">
            Source-based draft · Review question quality and curriculum alignment before classroom
            use.
          </p>
        </section>
        <section className="min-w-0">
          {result ? (
            <>
              <div className="result-grid mb-4">
                {(papers.length ? papers : [{ title: resultTitle, language: resultLanguage, result }]).map((paper, index) => <Button key={index} variant="outline" className="result-card whitespace-normal h-auto justify-start" onClick={() => { setPaperIndex(index); setEditorOpen(true); }}><FileCheck2 />{paper.title}</Button>)}
              </div>
              <ResultDialog open={editorOpen} onOpenChange={setEditorOpen} title={`${resultTitle} · Assessment`}>
              {papers.length > 0 && <div className="mb-4 flex flex-wrap gap-2 rounded-md border p-3 no-print" role="tablist" aria-label="Prepared question papers">
                {papers.map((paper, index) => <Button key={index} role="tab" aria-selected={paperIndex === index} variant={paperIndex === index ? "default" : "outline"} onClick={() => setPaperIndex(index)}>{paper.title}</Button>)}
              </div>}
              <div className="flex flex-wrap justify-between gap-3 no-print">
                <div className="grid w-full grid-cols-3 gap-2 border-b">
                  {[
                    ["blueprint", "Blueprint"],
                    ["paper", "Question paper"],
                    ["key", "Marking scheme"],
                  ].map(([id, label]) => (
                    <Button
                      key={id}
                      variant="ghost"
                      className={`tab-button ${tab === id ? "selected" : ""}`}
                      onClick={() => setTab(id ?? "blueprint")}
                    >
                      {t(label ?? "")}
                    </Button>
                  ))}
                </div>
              </div>
              <div className="mt-5">
                <OutputActions
                  text={shown}
                  title={`${resultTitle} - ${tab}`}
                  onDictate={dictate}
                  {...(tab === "paper" ? { printSelector: ".page-canvas-sheet" } : {})}
                />
              </div>
              <SaveWork
                workspace={props.workspace}
                featureId="blueprint-builder"
                language={resultLanguage}
                content={completeOutput}
                defaultTitle={`${resultTitle} · ${settings.exam}`}
              />
              {tab === "key" && <label className="field-label mt-5 no-print">
                Edit marking scheme · {resultTitle}
                <textarea className="field min-h-64 font-mono text-sm" value={shown} onChange={(event) => editResult("key", event.target.value)} />
              </label>}
              {tab === "blueprint" ? (
                <>
                  <div className="my-6 flex items-center justify-between">
                    <h2 className="font-serif text-xl">Three-way blueprint</h2>
                    <span className="pill tone-sage">
                      {result.total} marks · {result.questions.length} questions
                    </span>
                  </div>
                  <div className="table-wrap">
                    <table className="blueprint-table">
                      <thead>
                        <tr>
                          <th>Content topic</th>
                          <th>Cognitive level</th>
                          <th>MCQ</th>
                          <th>Short answer</th>
                          <th>Essay</th>
                          <th>Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {topics.map((topicKey) => {
                          const [topic, objective] = topicKey.split("|");
                          const questions = result.questions.filter(
                            (q) => q.topic === topic && q.objective === objective,
                          );
                          return (
                            <tr key={topicKey}>
                              <td>{topic}</td>
                              <td>{objective}</td>
                              {["MCQ", "Short Answer", "Essay"].map((type) => (
                                <td key={type}>
                                  {questions
                                    .filter((q) => q.type === type)
                                    .reduce((sum, q) => sum + q.marks, 0) || "—"}
                                </td>
                              ))}
                              <td>{questions.reduce((sum, q) => sum + q.marks, 0)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr>
                          <td colSpan={2}>{t("Total marks")}</td>
                          {["MCQ", "Short Answer", "Essay"].map((type) => (
                            <td key={type}>
                              {result.questions
                                .filter((q) => q.type === type)
                                .reduce((sum, q) => sum + q.marks, 0)}
                            </td>
                          ))}
                          <td>{result.total}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </>
              ) : tab === "paper" ? (
                <div className="mt-4">
                  <PageCanvasEditor
                    text={shown}
                    boxes={currentPaperLayout}
                    onChange={editPaperCanvas}
                    onTextChange={(value) => editResult("paper", value)}
                    label={`Question paper editor · ${resultTitle}`}
                  />
                </div>
              ) : (
                <div className="document-sheet mt-6">
                  <pre className="document-text">{shown}</pre>
                </div>
              )}
              </ResultDialog>
            </>
          ) : (
            <div className="empty-state mt-10">
              <div className="tool-icon tone-peach mx-auto mb-5">
                <FileCheck2 />
              </div>
              <h2 className="font-serif text-2xl text-foreground">A thoughtful test starts here</h2>
              <p className="mt-3">
                Your blueprint, question paper and marking scheme will appear here.
              </p>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
