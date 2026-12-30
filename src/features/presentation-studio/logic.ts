import type { Language } from "@/core/types/workspace";
import { extractPatternHeadings, followPattern } from "@/core/patterns";
import { sourceFacts } from "@/core/generationHistory";
import {
  decodeLevel,
  encodeLevel,
  isMetaPrompt,
  isStructuralTitle,
  parseSlideOutline,
  type SampleSlide,
} from "@/core/sampleSkeleton";
import { localize, TEACHING_ACTIONS } from "@/core/languages";
export interface PresentationSlide {
  id: string;
  title: string;
  bullets: string[];
  notes: string;
  language?: Language;
}
function makeNotes(
  language: Language,
  hook: string,
  explanation: string,
  activity: string,
  check: string,
  summary: string,
): string {
  const headings =
    language === "en"
      ? [
          "LESSON HOOK / INTRO",
          "EXPLANATION POINTS",
          "BOARD / ACTIVITY PROMPT",
          "CHECKING FOR UNDERSTANDING",
          "SUMMARY",
        ]
      : ["Introduction", "Explain", "Learning activity", "Check your understanding", "Summary"].map(
          (text) => localize(language, text),
        );
  return headings
    .map(
      (heading, index) =>
        `${heading}\n${[hook, explanation, activity, check, summary][index] ?? ""}`,
    )
    .join("\n\n");
}
export function createPresentation(
  content: string,
  title: string,
  language: Language,
  pattern = "",
  variant = 0,
  theme = "warm-editorial",
  sampleSlides?: SampleSlide[],
): PresentationSlide[] {
  const sentences = sourceFacts(content)
    .filter((line) => !isMetaPrompt(line))
    .slice(0, 10);
  if (!sentences.length) throw new Error("Add complete source notes first.");
  const outline = sampleSlides ?? parseSlideOutline(pattern);
  if (outline.length >= 2 && outline.some((slide) => slide.bullets.length))
    return fillSampleDeck(outline, sourceFacts(content).filter((line) => !isMetaPrompt(line)), title, language, variant);
  const headings = extractPatternHeadings(pattern);
  const titles = (headings.length > 1 ? headings.slice(1) : headings).filter(
    (heading) => !/objective|outcome|hook|intro/i.test(heading),
  );
  const actions = TEACHING_ACTIONS[language];
  const l = (text: string) => localize(language, text);
  const themeIndex = [
    "chalkboard-classic",
    "warm-editorial",
    "botanical-sage",
    "ocean-slate",
    "sunlit-sand",
    "minimal-ivory",
    "civic-indigo",
    "high-contrast-print",
  ].indexOf(theme);
  const angle = (variant + Math.max(0, themeIndex)) % 4;
  const note = (facts: string[], offset: number) =>
    makeNotes(
      language,
      actions.hooks[(angle + offset) % 4] ?? "",
      facts.join(" "),
      actions.activities[(angle + offset) % 4] ?? "",
      actions.checks[(angle + offset) % 4] ?? "",
      facts[0] ?? title,
    );
  const slides: PresentationSlide[] = [
    {
      id: "slide-1",
      title: title.trim() || l("Key idea"),
      bullets: [actions.hooks[angle] ?? "", actions.checks[angle] ?? ""],
      notes: note(sentences.slice(0, 1), 0),
      language,
    },
  ];
  const rotated = [
    ...sentences.slice(variant % sentences.length),
    ...sentences.slice(0, variant % sentences.length),
  ];
  for (let index = 0; index < rotated.length; index += 2) {
    const group = rotated.slice(index, index + 2);
    slides.push({
      id: `slide-${slides.length + 1}`,
      title: titles[index / 2] ?? `${l("Key idea")} ${index / 2 + 1}`,
      bullets: group,
      notes: followPattern(pattern, note(group, index / 2 + 1)),
      language,
    });
  }
  slides.push({
    id: `slide-${slides.length + 1}`,
    title: l("Learning activity"),
    bullets: [
      actions.activities[(angle + 1) % 4] ?? "",
      sentences[variant % sentences.length] ?? title,
    ],
    notes: note(sentences.slice(0, 2), 1),
    language,
  });
  slides.push({
    id: `slide-${slides.length + 1}`,
    title: l("Check your understanding"),
    bullets: [actions.checks[(angle + 2) % 4] ?? "", actions.checks[(angle + 3) % 4] ?? ""],
    notes: note(sentences.slice(0, 2), 2),
    language,
  });
  slides.push({
    id: `slide-${slides.length + 1}`,
    title: l("Summary"),
    bullets: sentences.slice(0, 3),
    notes: note(sentences.slice(0, 3), 3),
    language,
  });
  return slides;
}
export function presentationToText(slides: PresentationSlide[]): string {
  return slides
    .map(
      (slide, index) =>
        `${index + 1}: ${slide.title}\n${slide.bullets.map((bullet) => { const { level, text } = decodeLevel(bullet); return `${"  ".repeat(level)}• ${text}`; }).join("\n")}\n\n${localize(slide.language ?? "en", "Teaching Notes")}\n${slide.notes}`,
    )
    .join("\n\n---\n\n");
}

/** Keeps the sample's slide count, titles that describe structure and every bullet level; fills new content only. */
export function fillSampleDeck(
  outline: SampleSlide[],
  facts: string[],
  title: string,
  language: Language,
  variant = 0,
): PresentationSlide[] {
  const actions = TEACHING_ACTIONS[language];
  const pool = [...facts.slice(variant % facts.length), ...facts.slice(0, variant % facts.length)];
  let cursor = 0;
  const nextFact = () => pool[cursor++ % pool.length] ?? title;
  return outline.map((sample, index) => {
    const bullets = sample.bullets.map((bullet) => encodeLevel(bullet.level, nextFact()));
    const first = decodeLevel(bullets[0] ?? "").text;
    const slideTitle =
      index === 0
        ? title.trim() || sample.title
        : isStructuralTitle(sample.title)
          ? sample.title
          : first.split(/\s+/).slice(0, 6).join(" ").replace(/[,.;:]$/, "") || sample.title;
    const content = bullets.map((bullet) => decodeLevel(bullet).text);
    return {
      id: `slide-${index + 1}`,
      title: slideTitle,
      bullets,
      notes: makeNotes(
        language,
        actions.hooks[(variant + index) % 4] ?? "",
        content.join(" "),
        actions.activities[(variant + index) % 4] ?? "",
        actions.checks[(variant + index) % 4] ?? "",
        content[0] ?? title,
      ),
      language,
    };
  });
}
