import { useEffect, useState } from "react";
import { useFeatureDraft } from "./useFeatureDraft";
import type { FeatureProps, Language } from "./types/workspace";
import { LANGUAGES, isLanguage } from "./languages";
import { useLanguage } from "./LanguageProvider";

import { PageScanner } from "./PageScanner";

interface SourceDraft {
  text: string;
  title: string;
  language: Language;
  selected: string;
}

interface SourceState {
  text: string;
  setText: (value: string) => void;
  title: string;
  setTitle: (value: string) => void;
  language: Language;
  setLanguage: (value: Language) => void;
  selected: string;
  select: (id: string) => void;
}

export function useSource({ source, workspace }: FeatureProps) {
  const [text, setText] = useState(source?.content ?? "");
  const [title, setTitle] = useState(source?.title ?? "Untitled notes");
  const [language, setLanguage] = useState<Language>(source?.language ?? "en");
  const [selected, setSelected] = useState(source?.id ?? "paste");
  useEffect(() => {
    if (source) {
      setText(source.content);
      setTitle(source.title);
      setLanguage(source.language);
      setSelected(source.id);
    }
  }, [source]);
  const select = (id: string) => {
    setSelected(id);
    const item = [...workspace.resources, ...workspace.outputs].find((r) => r.id === id);
    if (item) {
      setText(item.content);
      setTitle(item.title);
      setLanguage(item.language);
    } else {
      setText("");
      setTitle("Untitled notes");
    }
  };
  return { text, setText, title, setTitle, language, setLanguage, selected, select };
}

export function useDraftSource(props: FeatureProps, featureId: string) {
  const { language: appLanguage } = useLanguage();
  const [draft, setDraft] = useFeatureDraft<SourceDraft>(
    props.workspace,
    `${featureId}-source`,
    {
      text: props.source?.content ?? "",
      title: props.source?.title ?? "Untitled notes",
      language: props.source?.language ?? appLanguage,
      selected: props.source?.id ?? "paste",
    },
    true,
  );

  useEffect(() => {
    if (!props.source) return;
    setDraft((current) => ({
      ...current,
      text: props.source?.content ?? current.text,
      title: props.source?.title ?? current.title,
      language: props.source?.language ?? current.language,
      selected: props.source?.id ?? "paste",
    }));
  }, [props.source]);
  // The page language is the reader's choice; a resource only sets its own content language.

  const setField = <K extends keyof SourceDraft>(key: K, value: SourceDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const select = (id: string) => {
    const item = [...props.workspace.resources, ...props.workspace.outputs].find(
      (r) => r.id === id,
    );
    setDraft((current) => ({
      ...current,
      selected: id,
      text: item?.content ?? "",
      title: item?.title ?? "Untitled notes",
      language: item?.language ?? current.language,
    }));
  };

  const state = {
    text: draft.text,
    setText: (value: string) => setField("text", value),
    title: draft.title,
    setTitle: (value: string) => setField("title", value),
    language: draft.language,
    setLanguage: (value: Language) => {
      setField("language", value);
    },
    selected: draft.selected,
    select,
  };
  return state;
}

export function SourceInput({
  workspace,
  state,
}: {
  workspace: FeatureProps["workspace"];
  state: SourceState;
}) {
  const { t } = useLanguage();
  return (
    <div className="space-y-4">
      <label className="field-label">
        {t("Source material")}
        <select
          className="field"
          value={state.selected}
          onChange={(e) => state.select(e.target.value)}
        >
          <option value="paste">{t("Paste your own text")}</option>
          <optgroup label="Resource vault">
            {workspace.resources.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title}
              </option>
            ))}
          </optgroup>
          {workspace.outputs.length > 0 && (
            <optgroup label="Saved outputs">
              {workspace.outputs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.title}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </label>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_120px]">
        <label className="field-label">
          {t("Document title")}
          <input
            className="field"
            value={state.title}
            onChange={(e) => state.setTitle(e.target.value)}
          />
        </label>
        <label className="field-label">
          {t("Language")}
          <select
            className="field"
            value={state.language}
            onChange={(e) => {
              if (isLanguage(e.target.value)) state.setLanguage(e.target.value);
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
      <PageScanner language={state.language} label="Quick Scan New Page" onExtract={(text) => { state.select("paste"); state.setText(text); }} />
      <label className="field-label">
        {t("Notes")}
        <textarea
          className="field min-h-36 resize-y"
          value={state.text}
          onChange={(e) => state.setText(e.target.value)}
          placeholder="Paste a chapter summary or select a saved resource…"
        />
      </label>
    </div>
  );
}
