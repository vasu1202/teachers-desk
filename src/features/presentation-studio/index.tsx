import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  FileDown,
  MonitorPlay,
  Presentation,
  Share2,
  ShieldAlert,
  ShoppingCart,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SourceInput, useDraftSource } from "@/core/SourceInput";
import { ResultDialog } from "@/core/ResultDialog";
import { saveFile } from "@/core/saveFile";
import { OutputActions } from "@/core/OutputActions";
import { PatternPanel } from "@/core/PatternPanel";
import { SaveWork } from "@/core/SaveWork";
import { useFeatureDraft } from "@/core/useFeatureDraft";
import type { FeatureProps } from "@/core/types/workspace";
import { createPresentation, presentationToText, type PresentationSlide } from "./logic";
import { recentGeneration, rememberGeneration } from "@/core/generationHistory";
import { useJobs } from "@/core/JobsProvider";
import { useLanguage } from "@/core/LanguageProvider";
import { buildPresentationBlob, downloadBlob, readPptxSample, type PptxSample } from "./pptx";
import { decodeLevel } from "@/core/sampleSkeleton";
import { FullscreenDeck, enterFullscreen } from "./FullscreenDeck";
import { UnblockNotice } from "./UnblockNotice";

type StudioTab = "slides" | "notes" | "present";

const CLASSROOM_THEMES = [
  { id: "chalkboard-classic", label: "Chalkboard Classic" },
  { id: "warm-editorial", label: "Warm Editorial" },
  { id: "botanical-sage", label: "Botanical Sage" },
  { id: "ocean-slate", label: "Ocean Slate" },
  { id: "sunlit-sand", label: "Sunlit Sand" },
  { id: "minimal-ivory", label: "Minimal Ivory" },
  { id: "civic-indigo", label: "Civic Indigo" },
  { id: "high-contrast-print", label: "High Contrast Print" },
] as const;

type ClassroomThemeId = (typeof CLASSROOM_THEMES)[number]["id"];

interface StudioDraft {
  slides: PresentationSlide[];
  pattern: string;
  theme: ClassroomThemeId;
  tab: StudioTab;
  active: number;
  selectedIds?: string[];
  decks?: { title: string; language: FeatureProps["workspace"]["resources"][number]["language"]; slides: PresentationSlide[] }[];
  deckIndex?: number;
  sampleDeck?: (PptxSample & { name: string }) | null;
}

function safeFileBaseName(rawTitle: string, fallback = "bed-desk-presentation"): string {
  const cleaned = rawTitle
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || fallback;
}

export default function PresentationStudio(props: FeatureProps) {
  const { runJob } = useJobs();
  const { t } = useLanguage();
  const [editorOpen, setEditorOpen] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const state = useDraftSource(props, "presentation-studio");
  const [draft, setDraft] = useFeatureDraft<StudioDraft>(
    props.workspace,
    "presentation-studio-settings",
    {
      slides: [],
      pattern: "",
      theme: "warm-editorial",
      tab: "slides",
      active: 0,
    },
  );
  const [error, setError] = useState("");
  const [pptxError, setPptxError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pptx, setPptx] = useState<Blob | null>(null);
  const [shareMessage, setShareMessage] = useState("");
  const [showCartPrompt, setShowCartPrompt] = useState(false);
  const [addedToCart, setAddedToCart] = useState(false);
  const [showUnblock, setShowUnblock] = useState(false);

  const activeIndex =
    draft.slides.length > 0 ? Math.max(0, Math.min(draft.active, draft.slides.length - 1)) : 0;
  const current = draft.slides[activeIndex];
  const cleanedSlides = draft.slides.map((slide) => ({
    ...slide,
    bullets: slide.bullets.map((b) => b.trimEnd()).filter((b) => b.trim()),
  }));
  const text = presentationToText(cleanedSlides);

  useEffect(() => {
    setPptx(null);
    setPptxError("");
    if (draft.active !== activeIndex) {
      setDraft((previous) => ({ ...previous, active: activeIndex }));
    }
  }, [draft.slides, draft.active, activeIndex, setDraft]);

  function update<K extends keyof StudioDraft>(key: K, value: StudioDraft[K]) {
    setDraft((previous) => ({ ...previous, [key]: value }));
  }

  function updateCurrent(patch: Partial<PresentationSlide>) {
    setDraft((previous) => ({
      ...previous,
      slides: previous.slides.map((slide, index) => index === activeIndex ? { ...slide, ...patch } : slide),
      decks: previous.decks?.map((deck, index) => index === (previous.deckIndex ?? 0) ? { ...deck, slides: previous.slides.map((slide, i) => i === activeIndex ? { ...slide, ...patch } : slide) } : deck) ?? [],
    }));
  }

  function handleBack() {
    if (typeof props.onBack === "function") {
      props.onBack();
      return;
    }
    props.onNavigate("home");
  }

  async function generate() {
    setError("");
    setPptxError("");
    setShareMessage("");

    const remaining = props.access.remainingUses("presentation-studio");
    if (!props.access.hasActivePass && remaining <= 0) {
      props.access.openUpgrade();
      return;
    }

    try {
      setBusy(true);
      const chosen = (draft.selectedIds ?? []).map((id) => props.workspace.resources.find((resource) => resource.id === id)).filter((resource) => resource !== undefined);
      const sources = chosen.length ? chosen : [{ title: state.title, content: state.text, language: state.language }];
      if (!props.access.hasActivePass && remaining < sources.length) throw new Error(`Preparing ${sources.length} decks needs ${sources.length} trial uses.`);
      const decks: NonNullable<StudioDraft["decks"]> = [];
      for (const source of sources) {
        const record = recentGeneration("presentation-studio", `${source.content}|${source.title}`);
        const slides = await runJob(`${source.title} · Presentation`, async (signal) => {
          const output = createPresentation(source.content, source.title, source.language, "", record.count, draft.theme, draft.sampleDeck?.slides);
          if (signal.aborted) throw new Error("Generation cancelled");
          return output;
        });
        if (!slides.length) throw new Error(`No slides could be made for ${source.title}.`);
        const allowance = await props.access.consumeUse("presentation-studio");
        if (!allowance.ok) throw new Error(allowance.message ?? "Trial finished");
        decks.push({ title: source.title, language: source.language, slides });
        setDraft((previous) => ({ ...previous, slides: decks[0]?.slides ?? slides, decks: [...decks], deckIndex: 0, active: 0, tab: "slides" }));
        props.workspace.saveOutput({ title: `${source.title} · Presentation`, featureId: "presentation-studio", language: source.language, status: "in_progress", content: presentationToText(slides) });
        rememberGeneration(record, slides.map((slide) => slide.notes.slice(0, 200)));
      }
      const first = decks[0];
      if (first) { state.setTitle(first.title); state.setLanguage(first.language); }
      setEditorOpen(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The presentation could not be prepared.");
    } finally { setBusy(false); }
  }

  async function preparePptx() {
    if (!cleanedSlides.length) return;
    setBusy(true);
    setPptxError("");
    try {
      const blob = await runJob(`${state.title} · PPTX export`, async () =>
        buildPresentationBlob(state.title, cleanedSlides, draft.theme, draft.sampleDeck?.palette),
      );
      setPptx(blob);
      setShowUnblock(true);
    } catch {
      setPptxError(
        "PowerPoint export could not be prepared right now. You can still download a clean text outline below.",
      );
    } finally {
      setBusy(false);
    }
  }

  function handleAddToMonthlyCart() {
    if (typeof props.access.addToCart === "function") {
      props.access.addToCart("presentation-studio", { billingCycle: "monthly" });
    }
    setAddedToCart(true);
    setShowCartPrompt(false);
  }

  function handleOpenCart() {
    setShowCartPrompt(false);
    if (typeof props.onNavigate === "function") {
      props.onNavigate("subscription-cart");
      return;
    }
    props.access.openUpgrade();
  }

  async function share() {
    if (!cleanedSlides.length) return;
    try {
      if (navigator.share) {
        await navigator.share({ title: state.title, text });
        setShareMessage("Share sheet opened.");
      } else {
        await navigator.clipboard.writeText(text);
        setShareMessage("Sharing is unavailable here, so the outline was copied instead.");
      }
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") return;
      setShareMessage("Sharing was unavailable. Use Copy or Download instead.");
    }
  }

  function dictate() {
    props.onNavigate("wpm-dictation", {
      id: "current-presentation",
      title: `${state.title} · Presentation`,
      featureId: "presentation-studio",
      language: state.language,
      content: text,
      status: "in_progress",
      createdAt: "",
      updatedAt: "",
      completedAt: null,
    });
  }

  const baseName = safeFileBaseName(state.title);

  return (
    <div className="presentation-studio min-w-0 overflow-x-hidden transition-opacity duration-200 motion-reduce:transition-none">
      {presenting && draft.slides.length > 0 && (
        <FullscreenDeck
          slides={draft.slides}
          active={activeIndex}
          onChange={(index) => update("active", Math.max(0, Math.min(draft.slides.length - 1, index)))}
          onClose={() => setPresenting(false)}
          theme={draft.theme}
          palette={draft.sampleDeck?.palette}
          deckTitle={state.title}
        />
      )}
      <div className="hidden">
        <Button
          type="button"
          variant="outline"
          className="min-h-11 min-w-11 px-3 transition-transform duration-150 active:scale-[0.98] motion-reduce:transition-none"
          onClick={handleBack}
          aria-label="Back"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t("Back")}</span>
        </Button>
      </div>

      <div className="eyebrow">FROM NOTES TO A TEACHABLE DECK</div>
      <h1 className="page-title mt-2 break-words">{t("Presentation studio")}</h1>
      <p className="mt-2 text-muted-foreground">Slides for your learners. Useful cues for you.</p>

      <div className="tool-layout">
        <section className="tool-settings min-w-0 space-y-5 no-print">
          <SourceInput workspace={props.workspace} state={state} />
          <details className="rounded-md border p-3"><summary className="cursor-pointer text-sm font-medium">Prepare multiple decks</summary><div className="mt-3 max-h-64 space-y-2 overflow-auto">
            <p className="text-xs text-muted-foreground">One deck per selected resource. Uses the same presentation sample.</p>
            {props.workspace.resources.filter((resource) => !resource.sample).map((resource) => <label key={resource.id} className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={busy} checked={(draft.selectedIds ?? []).includes(resource.id)} onChange={(e) => update("selectedIds", e.target.checked ? [...(draft.selectedIds ?? []), resource.id] : (draft.selectedIds ?? []).filter((id) => id !== resource.id))} />{resource.title}</label>)}
          </div></details>

          <div className="field-label block">
            Sample presentation (.pptx)
            <span className="block font-normal text-muted-foreground">
              Keeps its colours, slide count and bullet levels; only the content changes.
            </span>
            {draft.sampleDeck ? (
              <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md border p-2">
                <span className="min-w-0 truncate text-sm">
                  {draft.sampleDeck.name} · {draft.sampleDeck.slides.length} slides
                </span>
                <Button type="button" variant="ghost" size="sm" onClick={() => update("sampleDeck", null)}>
                  Remove
                </Button>
              </div>
            ) : (
              <input
                type="file"
                accept=".pptx"
                aria-label="Sample presentation"
                className="field mt-1.5 w-full"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (!file) return;
                  setError("");
                  readPptxSample(file)
                    .then((sample) => update("sampleDeck", { ...sample, name: file.name }))
                    .catch((cause) =>
                      setError(cause instanceof Error ? cause.message : "This sample could not be read."),
                    );
                }}
              />
            )}
          </div>

          {!draft.sampleDeck && (
          <label className="field-label block">
            {t("Classroom theme")}
            <select
              className="field min-h-11 mt-1.5 w-full"
              value={draft.theme}
              onChange={(event) => update("theme", event.target.value as ClassroomThemeId)}
            >
              {CLASSROOM_THEMES.map((theme) => (
                <option key={theme.id} value={theme.id}>
                  {theme.label}
                </option>
              ))}
            </select>
          </label>
          )}

          <Button
            type="button"
            className="min-h-11 w-full transition-transform duration-150 active:scale-[0.98] motion-reduce:transition-none"
            disabled={(!(draft.selectedIds ?? []).length && !state.text.trim()) || busy}
            onClick={() => void generate()}
          >
            <Sparkles className="h-4 w-4" />
            <span>
              {busy ? "Preparing decks…" : t("Make slides & notes")} ·{" "}
              {props.access.hasActivePass
                ? "Pro"
                : `${props.access.remainingUses("presentation-studio")} free`}
            </span>
          </Button>

          <p className="text-xs leading-relaxed text-muted-foreground">
            Source-based draft · Generates distinct framing across runs; review every slide and
            adapt teaching prompts to your class.
          </p>
        </section>

        <section className="min-w-0">
          {showCartPrompt && current && (
            <div
              role="region"
              aria-label="Monthly subscription cart prompt"
              className="mb-5 rounded-lg border bg-card p-4 shadow-sm transition-all duration-200 motion-reduce:transition-none no-print"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    Liked this presentation tool?
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    Add it to your <strong>monthly subscription</strong> cart (with expiry reminders
                    to your mobile number) or open your cart to customize tools and database
                    add-ons.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="min-h-11 min-w-11 shrink-0"
                  onClick={() => setShowCartPrompt(false)}
                  aria-label="Dismiss cart prompt"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  className="min-h-11 transition-transform duration-150 active:scale-[0.98] motion-reduce:transition-none"
                  onClick={handleAddToMonthlyCart}
                >
                  <ShoppingCart className="h-4 w-4" />
                  <span>Add to Monthly Cart</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-11 transition-transform duration-150 active:scale-[0.98] motion-reduce:transition-none"
                  onClick={handleOpenCart}
                >
                  Open Cart
                </Button>
              </div>
            </div>
          )}

          {addedToCart && (
            <p className="mb-4 rounded-md border px-3 py-2 text-xs text-muted-foreground no-print">
              Added to your monthly subscription cart.{" "}
              <Button variant="link" onClick={handleOpenCart}>
                View Cart & Mobile Expiry Reminder
              </Button>
            </p>
          )}

          {current ? (
            <>
              <div className="result-grid">
                {(draft.decks?.length ? draft.decks : [{ title: state.title, language: state.language, slides: draft.slides }]).map((deck, index) => <Button key={index} variant="outline" className="result-card h-auto whitespace-normal justify-start" onClick={() => { update("slides", deck.slides); update("deckIndex", index); update("active", 0); state.setTitle(deck.title); state.setLanguage(deck.language); setEditorOpen(true); }}><Presentation />{deck.title} · {deck.slides.length} slides</Button>)}
              </div>
              <ResultDialog open={editorOpen} onOpenChange={setEditorOpen} title={`${state.title} · Presentation`}>
              <div
                className="studio-tabs flex flex-wrap gap-2 no-print"
                role="tablist"
                aria-label="Presentation views"
              >
                {(
                  [
                    ["slides", "Slides"],
                    ["notes", "Teaching Notes"],
                    ["present", "Present / Teach"],
                  ] as const
                ).map(([id, label]) => (
                  <Button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={draft.tab === id}
                    variant={draft.tab === id ? "default" : "outline"}
                    className="min-h-11 flex-1 transition-transform duration-150 active:scale-[0.98] motion-reduce:transition-none"
                    onClick={() => {
                      if (id === "present") {
                        enterFullscreen();
                        setPresenting(true);
                      }
                      update("tab", id);
                    }}
                  >
                    {id === "present" && <MonitorPlay className="h-4 w-4" />}
                    <span>{t(label)}</span>
                  </Button>
                ))}
              </div>

              <label className="field-label mt-5 block no-print">
                Presentation heading
                <input
                  className="field min-h-11 mt-1.5 w-full font-serif text-lg"
                  aria-label="Presentation heading"
                  value={state.title}
                  onChange={(event) => state.setTitle(event.target.value)}
                />
              </label>
              <label className="field-label mt-5 block no-print">
                {t("Current slide")}
                <select
                  className="field min-h-11 mt-1.5 w-full"
                  value={activeIndex}
                  onChange={(event) => update("active", Number(event.target.value))}
                >
                  {draft.slides.map((slide, index) => (
                    <option key={slide.id} value={index}>
                      Slide {index + 1} · {slide.title}
                    </option>
                  ))}
                </select>
              </label>

              {draft.tab === "slides" && (
                <div className="mt-5 space-y-4 no-print">
                  <label className="field-label block">
                    {t("Slide title")}
                    <input
                      className="field min-h-11 mt-1.5 w-full"
                      value={current.title}
                      onChange={(event) => updateCurrent({ title: event.target.value })}
                    />
                  </label>
                  <label className="field-label block">
                    {t("Slide points")}
                    <span className="font-normal text-muted-foreground">One point per line · start with two spaces per sub-level</span>
                    <textarea
                      className="field min-h-52 mt-1.5 w-full"
                      value={current.bullets.join("\n")}
                      onChange={(event) =>
                        updateCurrent({
                          bullets: event.target.value.split("\n"),
                        })
                      }
                    />
                  </label>
                  <div
                    data-theme={draft.theme}
                    className="document-sheet slide-preview min-w-0 break-words transition-opacity duration-200 motion-reduce:transition-none"
                  >
                    <span className="eyebrow">SLIDE {activeIndex + 1}</span>
                    <input
                      aria-label="Slide heading on preview"
                      className="mt-3 w-full rounded-sm border border-transparent bg-transparent font-serif text-2xl hover:border-border focus:border-ring focus:outline-hidden"
                      value={current.title}
                      onChange={(event) => updateCurrent({ title: event.target.value })}
                    />
                    <ul className="mt-5 list-disc space-y-2 pl-5">
                      {current.bullets
                        .filter((bullet) => bullet.trim().length > 0)
                        .map((bullet, index) => {
                          const { level, text } = decodeLevel(bullet);
                          return (
                            <li key={index} className="break-words" style={{ marginInlineStart: `${level * 1.5}rem` }}>
                              {text}
                            </li>
                          );
                        })}
                    </ul>
                  </div>
                </div>
              )}

              {draft.tab === "notes" && (
                <label className="field-label mt-5 block">
                  Teaching notes for slide {activeIndex + 1}
                  <textarea
                    className="field document-text min-h-[480px] mt-1.5 w-full"
                    value={current.notes}
                    onChange={(event) => updateCurrent({ notes: event.target.value })}
                  />
                  <span className="mt-1.5 block text-xs font-normal leading-relaxed text-muted-foreground">
                    Edit the hook, explanation, board/activity prompt, understanding check, and
                    summary.
                  </span>
                </label>
              )}

              {draft.tab === "present" && (
                <div className="teach-mode mt-5 min-w-0">
                  <Button
                    type="button"
                    className="min-h-12 no-print"
                    onClick={() => {
                      enterFullscreen();
                      setPresenting(true);
                    }}
                  >
                    <MonitorPlay className="h-4 w-4" />
                    <span>{t("Present full screen")}</span>
                  </Button>
                  <div
                    data-theme={draft.theme}
                    className="teach-slide min-w-0 break-words transition-opacity duration-200 motion-reduce:transition-none"
                  >
                    <span className="eyebrow">
                      {activeIndex + 1} / {draft.slides.length}
                    </span>
                    <h2 className="break-words">{current.title}</h2>
                    <ul>
                      {current.bullets
                        .filter((bullet) => bullet.trim().length > 0)
                        .map((bullet, index) => {
                          const { level, text } = decodeLevel(bullet);
                          return (
                            <li key={index} className="break-words" style={{ marginInlineStart: `${level * 1.5}rem` }}>
                              {text}
                            </li>
                          );
                        })}
                    </ul>
                  </div>
                  <details className="teach-notes">
                    <summary>{t("Show teaching notes")}</summary>
                    <pre className="whitespace-pre-wrap break-words">{current.notes}</pre>
                  </details>
                  <div className="grid grid-cols-2 gap-3 no-print">
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-12 transition-transform duration-150 active:scale-[0.98] motion-reduce:transition-none"
                      disabled={activeIndex === 0}
                      onClick={() => update("active", activeIndex - 1)}
                    >
                      <ChevronLeft className="h-4 w-4" />
                      <span>{t("Previous")}</span>
                    </Button>
                    <Button
                      type="button"
                      className="min-h-12 transition-transform duration-150 active:scale-[0.98] motion-reduce:transition-none"
                      disabled={activeIndex === draft.slides.length - 1}
                      onClick={() => update("active", activeIndex + 1)}
                    >
                      <span>{t("Next")}</span>
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}

              <div className="mt-6 space-y-4 no-print">
                <OutputActions
                  text={text}
                  title={`${state.title} - presentation`}
                  onDictate={dictate}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-11 transition-transform duration-150 active:scale-[0.98] motion-reduce:transition-none"
                  onClick={() => void share()}
                >
                  <Share2 className="h-4 w-4" />
                  <span>{t("Share")}</span>
                </Button>
                {shareMessage && <p className="text-xs text-muted-foreground">{shareMessage}</p>}

                <div className="export-panel">
                  <div>
                    <h3 className="text-sm font-medium">PowerPoint with speaker notes</h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Prepare first, then download. Works without sending your notes to another
                      service.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-11 transition-transform duration-150 active:scale-[0.98] motion-reduce:transition-none"
                      disabled={busy}
                      onClick={() => void preparePptx()}
                    >
                      <Presentation className="h-4 w-4" />
                      <span>{busy ? "Preparing…" : "Prepare PPTX"}</span>
                    </Button>
                    {pptx && (
                      <Button
                        type="button"
                        className="min-h-11 transition-transform duration-150 active:scale-[0.98] motion-reduce:transition-none"
                        onClick={() => void saveFile(pptx, `${baseName}.pptx`).catch(() => setPptxError("Saving failed. Try again in your phone browser."))}
                      >
                        <Download className="h-4 w-4" />
                        <span>Download .pptx</span>
                      </Button>
                    )}
                    {pptx && (
                      <Button
                        type="button"
                        variant="ghost"
                        className="min-h-11"
                        onClick={() => setShowUnblock(true)}
                      >
                        <ShieldAlert className="h-4 w-4" />
                        <span>{t("File won't open?")}</span>
                      </Button>
                    )}
                    {pptxError && (
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11"
                        onClick={() =>
                          downloadBlob(
                            new Blob([text], {
                              type: "text/plain;charset=utf-8",
                            }),
                            `${baseName}-outline.txt`,
                          )
                        }
                      >
                        <FileDown className="h-4 w-4" />
                        <span>Download text outline</span>
                      </Button>
                    )}
                  </div>
                </div>

                <SaveWork
                  workspace={props.workspace}
                  featureId="presentation-studio"
                  language={state.language}
                  content={text}
                  defaultTitle={`${state.title} · Presentation`}
                />
              </div>
              </ResultDialog>
            </>
          ) : (
            <div className="empty-state mt-10">
              <div className="tool-icon tone-sun mx-auto mb-5">
                <Presentation />
              </div>
              <h2 className="font-serif text-2xl text-foreground">
                Your next lesson, ready to present
              </h2>
              <p className="mt-3">
                Choose notes or a saved output, then make your slides and teaching notes.
              </p>
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="mt-4 rounded-md bg-sun p-3 text-sm text-sun-foreground no-print"
            >
              {error}
            </p>
          )}
          {pptxError && (
            <p
              role="alert"
              className="mt-4 rounded-md bg-sun p-3 text-sm text-sun-foreground no-print"
            >
              {pptxError}
            </p>
          )}
        </section>
      </div>
      <UnblockNotice open={showUnblock} onOpenChange={setShowUnblock} />
    </div>
  );
}
