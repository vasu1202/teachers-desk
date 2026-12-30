import { openExternal } from "@/core/openExternal";
import { useState } from "react";
import { BookOpen, Search, CornerDownLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LANGUAGES, isLanguage } from "@/core/languages";
import { useLanguage } from "@/core/LanguageProvider";
import { useLocalState } from "@/core/localState";
import { useJobs } from "@/core/JobsProvider";
import { FEATURES_CONFIG } from "@/app/featureRegistry";
import type { FeatureProps, Language } from "@/core/types/workspace";
import { GLOSSARY_SUGGESTIONS, lookupGlossary, type GlossaryEntry } from "./glossary";
export default function Dictionary(props: FeatureProps) {
  const { language: appLanguage, setLanguage: setAppLanguage, t } = useLanguage();
  const { runJob } = useJobs();
  const language = appLanguage;
  const [word, setWord] = useState("");
  const [entry, setEntry] = useState<GlossaryEntry | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [stored, setHistory, storageError] = useLocalState<GlossaryEntry[]>(
    "bed_desk_dictionary_history",
    [],
  );
  const history = Array.isArray(stored) ? stored : [];
  const [target, setTarget] = useState("lesson-plan");
  async function lookup(value = word) {
    if (!value.trim()) return;
    setWord(value);
    setMessage("");
    const offline = lookupGlossary(value, language);
    if (offline) {
      setEntry(offline);
      setHistory((items) => [...(Array.isArray(items) ? items : []), offline]);
      return;
    }
    setBusy(true);
    setEntry(null);
    try {
      const result = await runJob(`Dictionary: ${value}`, async (signal) => {
        const response = await fetch(
          `https://${language === "ml" ? "ml" : language}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(value.trim())}`,
          { signal },
        );
        if (!response.ok) throw new Error("No entry found");
        const json = (await response.json()) as { extract?: string; title?: string; type?: string };
        if (!json.extract || json.type === "disambiguation")
          throw new Error("No exact entry found");
        return {
          word: json.title ?? value,
          definition: json.extract,
          example: "",
          source: "Wikipedia reference summary",
        };
      });
      setEntry(result);
      setHistory((items) => [...(Array.isArray(items) ? items : []), result]);
    } catch {
      setMessage(
        "This word is not in the offline glossary, or online lookup is unavailable. Try a suggested classroom term or open Wiktionary.",
      );
    } finally {
      setBusy(false);
    }
  }
  function insert() {
    if (!entry) return;
    const key = `${target}-source`;
    const existing = props.workspace.drafts[key]?.payload;
    const previous =
      existing && typeof existing === "object" ? (existing as Record<string, unknown>) : {};
    props.workspace.saveDraft(key, {
      ...previous,
      title: typeof previous["title"] === "string" ? previous["title"] : entry.word,
      selected: "paste",
      language,
      text: [
        typeof previous["text"] === "string" ? previous["text"] : "",
        `${entry.word}: ${entry.definition}`,
        entry.example,
      ]
        .filter(Boolean)
        .join("\n\n"),
    });
    setMessage("Inserted into your draft without replacing existing notes.");
  }
  return (
    <>
      <div className="eyebrow">WORDS FOR THE CLASSROOM · FREE</div>
      <h1 className="page-title mt-2">{t("Companion Dictionary")}</h1>
      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <section className="min-w-0 space-y-4">
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void lookup();
            }}
          >
            <label className="field-label">
              {t("Language")}
              <select
                className="field"
                value={language}
                onChange={(event) => {
                  if (isLanguage(event.target.value)) {
                    setAppLanguage(event.target.value);
                    setEntry(null);
                  }
                }}
              >
                {LANGUAGES.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field-label">
              {t("Word")}
              <input
                className="field"
                required
                value={word}
                onChange={(event) => setWord(event.target.value)}
              />
            </label>
            <Button disabled={busy || !word.trim()}>
              <Search />
              {busy ? "Searching…" : t("Search")}
            </Button>
          </form>
          <div className="flex flex-wrap gap-2">
            {GLOSSARY_SUGGESTIONS.map((value) => (
              <Button variant="outline" key={value} onClick={() => void lookup(value)}>
                {lookupGlossary(value, language)?.word ?? value}
              </Button>
            ))}
          </div>
          {entry && (
            <div className="border-t pt-5" lang={language}>
              <h2 className="font-serif text-2xl">{entry.word}</h2>
              <p className="mt-3 leading-relaxed">{entry.definition}</p>
              {entry.example && (
                <p className="mt-4 border-l-2 pl-3 text-sm text-muted-foreground">
                  {entry.example}
                </p>
              )}
              <p className="mt-3 text-xs text-muted-foreground">{entry.source}</p>
              <label className="field-label mt-5">
                Draft
                <select
                  className="field"
                  value={target}
                  onChange={(event) => setTarget(event.target.value)}
                >
                  {FEATURES_CONFIG.filter((feature) =>
                    [
                      "lesson-plan",
                      "blueprint-builder",
                      "presentation-studio",
                      "wpm-dictation",
                    ].includes(feature.id),
                  ).map((feature) => (
                    <option key={feature.id} value={feature.id}>
                      {t(feature.shortTitle)}
                    </option>
                  ))}
                </select>
              </label>
              <Button className="mt-3" onClick={insert}>
                <CornerDownLeft />
                {t("Insert into Draft")}
              </Button>
            </div>
          )}
          {(message || storageError) && (
            <p role="status" className="text-sm text-muted-foreground">
              {message || storageError}
            </p>
          )}
          <Button variant="link" asChild>
            <a
              href={`https://${language}.wiktionary.org/wiki/${encodeURIComponent(word || "Wiktionary:Main_Page")}`}
              target="_blank"
              rel="noopener noreferrer"
 onClick={openExternal}
            >
              Open Wiktionary ↗
            </a>
          </Button>
        </section>
        <section className="min-w-0">
          <h2 className="mb-5 flex items-center gap-2 font-serif text-xl">
            <BookOpen className="size-5" />
            {t("Recent words")}
          </h2>
          <div className="space-y-2">
            {history
              .slice()
              .reverse()
              .slice(0, 20)
              .map((item, index) => (
                <Button
                  variant="ghost"
                  className="h-auto w-full justify-start whitespace-normal border-b py-3 text-left"
                  key={index}
                  onClick={() => setEntry(item)}
                >
                  {item.word}
                </Button>
              ))}
          </div>
        </section>
      </div>
    </>
  );
}
