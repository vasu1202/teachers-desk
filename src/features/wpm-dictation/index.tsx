import { useEffect, useRef, useState } from "react";
import {
  Headphones,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipBack,
  SkipForward,
  Square,
  Volume2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { SourceInput, useDraftSource } from "@/core/SourceInput";
import { PatternPanel } from "@/core/PatternPanel";
import { SaveWork } from "@/core/SaveWork";
import { useFeatureDraft } from "@/core/useFeatureDraft";
import type { FeatureProps } from "@/core/types/workspace";
import { chunkText, DICTATION_LIMITS, withCues, splitWords, splitWordPairs, dictationGapMs, type DictationMode, smartReaderChunks, adaptiveGapMs } from "./logic";
import { LANGUAGES } from "@/core/languages";
import { useLanguage } from "@/core/LanguageProvider";

interface DictationSettings {
  wpm: number;
  gap: number;
  cues: boolean;
  pattern: string;
  mode?: DictationMode;
  words?: number;
}

export default function Dictation(props: FeatureProps) {
  const { t } = useLanguage();
  const state = useDraftSource(props, "wpm-dictation");
  const [settings, setSettings] = useFeatureDraft<DictationSettings>(
    props.workspace,
    "wpm-settings",
    {
      wpm: 20,
      gap: 2,
      cues: false,
      pattern: "",
      mode: "pair",
    },
  );
  const { wpm, gap, cues, pattern } = settings;
  const mode: DictationMode = settings.mode ?? "pair";
  const update = <K extends keyof DictationSettings>(key: K, value: DictationSettings[K]) =>
    setSettings((current) => ({ ...current, [key]: value }));
  const chunks = smartReaderChunks(state.text, state.language, settings.words ?? 2);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceId, setVoiceId] = useState("");
  const [active, setActive] = useState(0);
  const [status, setStatus] = useState<"stopped" | "playing" | "paused" | "finished">("stopped");
  const [supported, setSupported] = useState(true);
  const [speechError, setSpeechError] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const watchdog = useRef<ReturnType<typeof setInterval> | null>(null);
  const keepAlive = useRef<ReturnType<typeof setInterval> | null>(null);
  const run = useRef(0);
  const playing = useRef(false);
  const activeRef = useRef(0);
  const charged = useRef(false);
  const latest = useRef({
    chunks,
    fullText: state.text,
    wpm,
    gap,
    cues,
    voiceId,
    voices,
    language: state.language,
    mode,
  });
  latest.current = {
    chunks,
    fullText: state.text,
    wpm,
    gap,
    cues,
    voiceId,
    voices,
    language: state.language,
    mode,
  };

  function cancel() {
    run.current++;
    playing.current = false;
    if (timer.current) clearTimeout(timer.current);
    if (watchdog.current) clearInterval(watchdog.current);
    if (keepAlive.current) clearInterval(keepAlive.current);
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }

  useEffect(() => {
    if (!("speechSynthesis" in window)) {
      setSupported(false);
      return;
    }
    const synth = window.speechSynthesis;
    const load = () => setVoices(synth.getVoices());
    load();
    synth.addEventListener("voiceschanged", load);
    return () => {
      synth.removeEventListener("voiceschanged", load);
      cancel();
    };
  }, []);

  useEffect(() => {
    cancel();
    charged.current = false;
    setStatus("stopped");
    setActive(0);
    activeRef.current = 0;
  }, [state.text, state.language, settings.words, gap]);

  useEffect(() => {
    const voice = voices.find((item) => item.lang.toLowerCase().startsWith(state.language));
    setVoiceId(voice?.voiceURI ?? "");
  }, [voices, state.language]);

  function speak(index: number) {
    const current = latest.current;
    const chunk = current.chunks[index];
    if (!chunk) {
      playing.current = false;
      setStatus("finished");
      if (!charged.current && current.chunks.length) {
        charged.current = true;
        void props.access.consumeUse("wpm-dictation").then((result) => {
          if (!result.ok) props.access.openUpgrade();
        });
      }
      return;
    }
    activeRef.current = index;
    setActive(index);
    setStatus("playing");
    playing.current = true;
    const token = run.current;
    const spoken = current.cues ? withCues(chunk, current.language) : chunk;
    const previous = current.chunks[index - 1];
    const paragraph =
      current.cues && index > 0 && previous && current.fullText.includes(`${previous}\n`)
        ? current.language === "ml"
          ? " പുതിയ ഖണ്ഡിക. "
          : " New paragraph. "
        : "";
    const utterance = new SpeechSynthesisUtterance(paragraph + spoken);
    const voice = current.voices.find((item) => item.voiceURI === current.voiceId);
    if (voice) utterance.voice = voice;
    utterance.lang =
      voice?.lang ?? LANGUAGES.find((item) => item.id === current.language)?.speech ?? "en-IN";
    // Single words are read briskly at a natural pace; the writing time is in the pause.
    utterance.rate = 1;
    const start = Date.now();
    let ended = false;
    let began = false;
    utterance.onstart = () => {
      began = true;
    };
    const clearSpeechTimers = () => {
      if (watchdog.current) clearInterval(watchdog.current);
      if (keepAlive.current) clearInterval(keepAlive.current);
    };
    const advance = () => {
      if (ended) return;
      ended = true;
      clearSpeechTimers();
      if (token !== run.current || !playing.current) return;
      // The pause starts when the voice finishes: exactly the chosen gap, nothing added.
      const wait =
        dictationGapMs(current.mode, current.chunks[index] ?? "", current.gap);
      timer.current = setTimeout(() => speak(index + 1), wait);
    };
    utterance.onend = advance;
    utterance.onerror = (event) => {
      if (token !== run.current || event.error === "canceled" || event.error === "interrupted")
        return;
      clearSpeechTimers();
      playing.current = false;
      setStatus("paused");
      setSpeechError("This voice could not play. Choose another available voice and try again.");
    };
    window.speechSynthesis.speak(utterance);
    keepAlive.current = setInterval(() => {
      if (token === run.current && playing.current) window.speechSynthesis.resume();
    }, 8000);
    watchdog.current = setInterval(() => {
      if (token !== run.current || !playing.current || ended) {
        clearSpeechTimers();
        return;
      }
      const synth = window.speechSynthesis;
      synth.resume();
      if (began && Date.now() - start > 1500 && !synth.speaking && !synth.pending) advance();
      else if (!began && Date.now() - start > 15000) {
        cancel();
        setStatus("paused");
        setSpeechError("The voice did not start. Tap Play to retry this phrase.");
      }
    }, 1500);
  }

  function start(index = activeRef.current) {
    if (!props.access.hasActivePass && props.access.remainingUses("wpm-dictation") <= 0) {
      props.access.openUpgrade();
      return;
    }
    if (status === "finished" && index === 0) charged.current = false;
    cancel();
    setSpeechError("");
    speak(index);
  }

  function move(index: number) {
    const next = Math.max(0, Math.min(chunks.length - 1, index));
    const wasPlaying = playing.current;
    cancel();
    activeRef.current = next;
    setActive(next);
    if (wasPlaying) speak(next);
    else setStatus("paused");
  }

  function stepWpm(change: number) {
    update(
      "wpm",
      Math.max(DICTATION_LIMITS.minWpm, Math.min(DICTATION_LIMITS.maxWpm, wpm + change)),
    );
  }

  const matchingVoice = voices.some((voice) => voice.lang.toLowerCase().startsWith(state.language));
  const localMalayalam = voices.some(
    (voice) => voice.lang.toLowerCase().startsWith("ml") && voice.localService,
  );

  return (
    <>
      <div className="eyebrow">WRITE AT YOUR OWN PACE</div>
      <h1 className="page-title mt-2">{t("Write-along dictation")}</h1>
      <p className="mt-2 text-muted-foreground">A quiet rhythm for your handwritten records.</p>
      <div className="tool-layout">
        <section className="tool-settings space-y-6 no-print">
          <SourceInput workspace={props.workspace} state={state} />
          <div className="border-t pt-5">
            <label className="field-label">
              {t("Voice")}
              <select
                className="field"
                value={voiceId}
                onChange={(e) => setVoiceId(e.target.value)}
              >
                <option value="">
                  Device default ({LANGUAGES.find((item) => item.id === state.language)?.label})
                </option>
                {voices
                  .filter((voice) => /^(en|ml|ta|te|hi|kn)/i.test(voice.lang))
                  .map((voice) => (
                    <option key={voice.voiceURI} value={voice.voiceURI}>
                      {voice.name} · {voice.lang}
                      {voice.localService ? " · local" : ""}
                    </option>
                  ))}
              </select>
            </label>
            {!matchingVoice && (
              <p className="mt-3 rounded-md bg-sun p-3 text-xs leading-relaxed text-sun-foreground">
                No {LANGUAGES.find((item) => item.id === state.language)?.label} voice was found.
                Your device default will be used and pronunciation may differ. Install the requested
                voice in device settings for reliable playback.
              </p>
            )}
            {state.language === "ml" && matchingVoice && !localMalayalam && (
              <p className="mt-3 rounded-md bg-sun p-3 text-xs leading-relaxed text-sun-foreground">
                The Malayalam voice may need an internet connection. For offline use, install a
                local Malayalam voice.
              </p>
            )}
          </div>
          <div className="rounded-md border p-4 space-y-2">
            <h2 className="font-medium">Smart Reader</h2>
            <p className="text-sm text-muted-foreground">Tables are introduced by column count and headings, then read row by row. Flowcharts are read in step order.</p>
            <p className="text-sm">Writing pause: base gap + 0.5 seconds per character, excluding spaces and punctuation. New sentences and lines start a new chunk.</p>
            <div className="grid grid-cols-2 gap-3">
              <label className="field-label">Words per chunk<select className="field" value={settings.words ?? 2} onChange={(e) => update("words", Number(e.target.value))}>{[1,2,3,4,5].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
              <label className="field-label">Base gap (seconds)<select className="field" value={gap} onChange={(e) => update("gap", Number(e.target.value))}>{[1,2,3,4,5].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
            </div>
            <p className="text-xs text-primary">Current chunk: {(adaptiveGapMs(chunks[active] ?? "", gap) / 1000).toFixed(1)} seconds after the voice finishes.</p>
          </div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="speak-cues" className="text-sm">
              {t("Speak punctuation & formatting")}
            </label>
            <Switch
              id="speak-cues"
              checked={cues}
              onCheckedChange={(value) => update("cues", value)}
            />
          </div>
          <PatternPanel
            workspace={props.workspace}
            featureId="wpm-dictation"
            language={state.language}
            pattern={pattern}
            onPatternChange={(value) => update("pattern", value)}
            onUseAsSource={state.setText}
          />
        </section>
        <section className="min-w-0">
          <div className="flex items-center justify-between no-print">
            <h2 className="font-medium">{t("Your writing queue")}</h2>
            <span className="text-xs text-muted-foreground">
              {chunks.length} phrases ·{" "}
              {Math.ceil(
                state.text.trim().split(/\s+/).filter(Boolean).length / 150 +
                  chunks.slice(0, -1).reduce((sum, chunk) => sum + adaptiveGapMs(chunk, gap), 0) / 60000,
              )}{" "}
              min
            </span>
          </div>
          <div className="mt-4 rounded-lg border bg-card p-5">
            <div className="flex items-center gap-2 text-xs text-primary">
              <Volume2 className="size-4" />
              {status === "playing"
                ? "Dictating"
                : status === "paused"
                  ? "Paused"
                  : status === "finished"
                    ? "All done"
                    : "Ready to write"}
            </div>
            <p className="my-6 min-h-16 font-serif text-2xl leading-relaxed">
              {chunks[active] ?? "Your next record starts with a few words."}
            </p>
            <div className="flex flex-wrap items-center gap-2 no-print">
              <Button
                size="icon"
                variant="outline"
                aria-label="Previous chunk"
                disabled={!chunks.length || active === 0}
                onClick={() => move(active - 1)}
              >
                <SkipBack />
              </Button>
              <Button
                disabled={!chunks.length || !supported}
                onClick={() => {
                  if (status === "playing") {
                    cancel();
                    setStatus("paused");
                  } else start(status === "finished" ? 0 : active);
                }}
              >
                {status === "playing" ? <Pause /> : <Play />}
                {status === "playing"
                  ? "Pause"
                  : `Play · ${props.access.hasActivePass ? "Pro" : `${props.access.remainingUses("wpm-dictation")} free`}`}
              </Button>
              <Button
                size="icon"
                variant="outline"
                aria-label="Replay chunk"
                title="Replay chunk"
                disabled={!chunks.length || !supported}
                onClick={() => start(active)}
              >
                <RotateCcw />
              </Button>
              <Button
                size="icon"
                variant="outline"
                aria-label="Next chunk"
                disabled={!chunks.length || active >= chunks.length - 1}
                onClick={() => move(active + 1)}
              >
                <SkipForward />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                aria-label="Stop"
                onClick={() => {
                  cancel();
                  charged.current = false;
                  setStatus("stopped");
                  setActive(0);
                  activeRef.current = 0;
                }}
              >
                <Square />
              </Button>
              <span className="ml-auto text-xs text-muted-foreground">
                {chunks.length ? active + 1 : 0} / {chunks.length}
              </span>
            </div>
            {!supported && (
              <p className="mt-3 text-destructive">
                This browser does not support speech playback. Try Chrome, Edge or Safari.
              </p>
            )}
            {speechError && <p className="mt-3 text-destructive">{speechError}</p>}
          </div>
          <div className="mt-5 max-h-[480px] overflow-auto rounded-lg border bg-card">
            {chunks.length ? (
              chunks.map((chunk, index) => (
                <div key={index} className={`chunk ${active === index ? "active" : ""}`}>
                  <span className="w-5 shrink-0 text-xs text-muted-foreground">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="flex-1">{chunk}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Play phrase ${index + 1}`}
                    disabled={!supported}
                    onClick={() => start(index)}
                  >
                    <Play className="size-3" />
                  </Button>
                </div>
              ))
            ) : (
              <div className="empty-state">
                <Headphones className="mx-auto mb-3 size-8 opacity-40" />
                <p>No phrases yet</p>
              </div>
            )}
          </div>
          {state.text.trim() && (
            <SaveWork
              workspace={props.workspace}
              featureId="wpm-dictation"
              language={state.language}
              content={state.text}
              defaultTitle={`${state.title} · Dictated record`}
            />
          )}
        </section>
      </div>
    </>
  );
}
