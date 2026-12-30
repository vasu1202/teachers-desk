// Pure helpers that keep a sample's layout (order, numbering style, indentation, mark tags)
// and swap in new content only. No sample wording is copied into generated slots.

export interface SkeletonLine {
  indent: string;
  marker: string;
  kind: "question" | "sub" | "bullet" | "text" | "blank";
  text: string;
  markTag: string;
}

const META_PATTERN =
  /explain\s+[“"'‘][^”"'’]+[”"'’]\s+(?:using|in relation to|with)|using the supplied notes|in relation to this statement|choose the missing term|^(?:system|assistant|user|prompt|instructions?)\s*:|ignore (?:previous|all)/i;

/** True when a line is an instruction/template leak rather than real content. */
export function isMetaPrompt(line: string): boolean {
  return META_PATTERN.test(line);
}

/** Removes stray, unbalanced brackets and dangling fragments such as "One Mark (" or ") 1.". */
export function cleanLabel(label: string): string {
  let text = label.replace(/^[\s)\]}.,:;-]+/, "").replace(/[\s([{,:;-]+$/, "");
  text = text.replace(/\(\s*\)/g, "").replace(/\s+\d+[.)]?$/, "");
  const opens = (text.match(/\(/g) ?? []).length;
  const closes = (text.match(/\)/g) ?? []).length;
  if (opens > closes) text = text.replace(/\((?![^(]*\))/g, "");
  if (closes > opens) text = text.replace(/(^|[^(]*?)\)/, "$1");
  return text.replace(/\s{2,}/g, " ").trim();
}

const MARK_TAG = /\s*(\[\s*\d+\s*\]|\(\s*\d+\s*marks?\s*\)|\(\s*\d+\s*\))\s*$/i;

export function parseSkeleton(sample: string): SkeletonLine[] {
  return sample
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((raw): SkeletonLine => {
      const expanded = raw.replace(/\t/g, "    ");
      const indent = /^\s*/.exec(expanded)?.[0] ?? "";
      const body = expanded.slice(indent.length);
      if (!body.trim()) return { indent: "", marker: "", kind: "blank", text: "", markTag: "" };
      const markTag = MARK_TAG.exec(body)?.[1] ?? "";
      const withoutTag = markTag ? body.replace(MARK_TAG, "") : body;
      const question = /^((?:Q\.?\s*)?\d{1,3}\s*[.)]|\d{1,3}\s*-)\s+/i.exec(withoutTag);
      if (question)
        return {
          indent,
          marker: question[1] ?? "",
          kind: "question",
          text: withoutTag.slice(question[0].length),
          markTag,
        };
      const sub = /^(\(?[a-hivx]{1,4}\)|[a-h][.)])\s+/i.exec(withoutTag);
      if (sub)
        return { indent, marker: sub[1] ?? "", kind: "sub", text: withoutTag.slice(sub[0].length), markTag };
      const bullet = /^([•●○◦▪■\-*–])\s+/.exec(withoutTag);
      if (bullet)
        return { indent, marker: bullet[1] ?? "", kind: "bullet", text: withoutTag.slice(bullet[0].length), markTag };
      return { indent, marker: "", kind: "text", text: withoutTag, markTag };
    });
}

/** Renumbers a marker in the sample's own style, e.g. "Q3." → "Q7.", "4)" → "2)". */
function renumber(marker: string, number: number): string {
  return marker.replace(/\d{1,3}/, String(number));
}

export interface SkeletonQuestion {
  number: number;
  prompt: string;
  marks: number;
  options: string[];
  /** Wording to use when the sample's slot has no option lines (so no orphan "which statement" stem). */
  recall?: string;
}

const SECTION_LIKE = /\d\s*[×x*]\s*\d|\bmarks?\b|\bsection\b|\bpart\s+[a-z0-9]\b/i;
const INLINE_OPTION = /(\(?[a-h]\))\s+/gi;

/** True when a line only finishes the wording of the line above (a wrapped PDF line). */
function isContinuation(line: SkeletonLine, previous: string): boolean {
  if (!previous) return false;
  if (line.kind === "bullet") return /^[-–]$/.test(line.marker) && !/[.?!:;)\]]["”’']?$/.test(previous.trim());
  if (line.kind !== "text") return false;
  if (SECTION_LIKE.test(line.text) && !/^\p{Ll}/u.test(line.text)) return false;
  return /^\p{Ll}/u.test(line.text) || !/[.?!:;)\]]["”’']?$/.test(previous.trim());
}

/** Keeps a label as written; only repairs it when a bracket was left open or closed by itself. */
function keepLabel(text: string): string {
  const opens = (text.match(/\(/g) ?? []).length;
  const closes = (text.match(/\)/g) ?? []).length;
  return opens === closes ? text.trimEnd() : cleanLabel(text);
}

/**
 * Lays questions into the sample's exact line structure: same order, numbering style,
 * indentation, option layout (including several options on one line) and mark tags.
 * Wrapped lines of the old questions are dropped so no old wording leaks.
 * Returns null when the sample's question count differs, so two sets are never merged.
 */
export function fillQuestionSkeleton(
  sample: string,
  questions: SkeletonQuestion[],
  supporting: string[] = [],
): string | null {
  const lines = parseSkeleton(sample);
  const slots = lines.filter((line) => line.kind === "question");
  if (!slots.length || slots.length !== questions.length) return null;
  // Count option markers under each question slot, so a slot without options gets recall wording.
  const optionSlots: number[] = [];
  let slot = -1;
  for (const line of lines) {
    if (line.kind === "question") optionSlots[++slot] = 0;
    else if (line.kind === "sub" && slot >= 0)
      optionSlots[slot] = (optionSlots[slot] ?? 0) + Math.max(1, (line.marker + " " + line.text).match(INLINE_OPTION)?.length ?? 1);
  }
  let q = -1;
  let option = 0;
  let support = 0;
  let previous = "";
  const output: string[] = [];
  const nextOption = (question: SkeletonQuestion) =>
    question.options[option++] ?? supporting[support++ % Math.max(1, supporting.length)] ?? "";
  for (const line of lines) {
    if (line.kind === "blank") {
      output.push("");
      previous = "";
      continue;
    }
    const question = q >= 0 ? questions[q] : undefined;
    if (line.kind === "question") {
      q++;
      option = 0;
      const current = questions[q];
      if (!current) continue;
      const tag = line.markTag ? ` ${line.markTag.replace(/\d+/, String(current.marks))}` : "";
      const text = (optionSlots[q] ?? 0) === 0 && current.options.length ? (current.recall ?? current.prompt) : current.prompt;
      const [first, ...rest] = text.split("\n");
      output.push(`${line.indent}${renumber(line.marker, q + 1)} ${first ?? ""}${tag}`);
      rest.forEach((part) => output.push(`${line.indent}${" ".repeat(line.marker.length + 1)}${part}`));
      previous = `${line.text}${line.markTag}`;
      continue;
    }
    if (isContinuation(line, previous)) continue;
    if (line.kind === "sub" && question) {
      // "(a) Textile   (b) Sugar" keeps both markers on one line with new options.
      const full = `${line.marker} ${line.text}`;
      const markers = Array.from(full.matchAll(INLINE_OPTION)).map((match) => match[1] ?? "");
      const parts = (markers.length ? markers : [line.marker]).map((marker) => {
        const text = nextOption(question);
        return text ? `${marker} ${text}` : "";
      }).filter(Boolean);
      if (parts.length) output.push(`${line.indent}${parts.join("    ")}${line.markTag ? ` ${line.markTag}` : ""}`);
      previous = `${full}${line.markTag}`;
      continue;
    }
    if (line.kind === "bullet" && question) {
      const text = nextOption(question);
      if (text) output.push(`${line.indent}${line.marker} ${text}${line.markTag ? ` ${line.markTag}` : ""}`);
      previous = `${line.text}${line.markTag}`;
      continue;
    }
    // Headings, header details and instructions keep their place and wording; leaked prompts are dropped.
    if (isMetaPrompt(line.text)) continue;
    const text = keepLabel(line.text);
    output.push(`${line.indent}${line.marker ? `${line.marker} ` : ""}${text}${line.markTag ? ` ${line.markTag}` : ""}`);
    previous = "";
  }
  return output.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export interface SampleSlide {
  title: string;
  bullets: { level: number; text: string }[];
}

const STRUCTURAL_TITLE =
  /^(?:introduction|intro|objectives?|learning (?:objectives?|outcomes?)|agenda|overview|summary|recap|review|conclusion|activity|activities|group work|questions?|quiz|check (?:your )?understanding|assessment|homework|assignment|thank you|references?)$/i;

/** True for titles that describe the deck's structure rather than the old topic. */
export function isStructuralTitle(title: string): boolean {
  return STRUCTURAL_TITLE.test(title.trim().replace(/[:.]$/, ""));
}

/** Reads a text outline ("Slide 1: …", headings, "---") into slides with bullet levels. */
export function parseSlideOutline(sample: string): SampleSlide[] {
  const slides: SampleSlide[] = [];
  let current: SampleSlide | null = null;
  let afterBreak = true;
  for (const line of parseSkeleton(sample)) {
    if (line.kind === "blank" || /^-{3,}$/.test(line.text.trim())) {
      afterBreak = true;
      continue;
    }
    const slideHeading = /^(?:slide\s*\d+\s*[:.\-–]?\s*)(.*)$/i.exec(line.text);
    const headingLike =
      /^#{1,6}\s/.test(line.text) ||
      /[:：]$/.test(line.text) ||
      (/[A-Z]/.test(line.text) && line.text === line.text.toUpperCase());
    const isTitle =
      !!slideHeading ||
      !current ||
      (!line.indent && line.kind === "text" && line.text.length <= 90 && (afterBreak || headingLike));
    afterBreak = false;
    if (isTitle) {
      const raw = slideHeading ? (slideHeading[1] ?? "") : line.text.replace(/^#{1,6}\s+/, "").replace(/[:：]$/, "");
      current = { title: cleanLabel(raw) || `Slide ${slides.length + 1}`, bullets: [] };
      slides.push(current);
      continue;
    }
    if (!current || isMetaPrompt(line.text)) continue;
    const level = Math.min(4, Math.floor(line.indent.length / 2));
    current.bullets.push({ level, text: line.text });
  }
  return slides;
}

/** Leading spaces encode bullet levels (two per level) so editing keeps the hierarchy. */
export function encodeLevel(level: number, text: string): string {
  return `${"  ".repeat(Math.max(0, level))}${text.trim()}`;
}
export function decodeLevel(bullet: string): { level: number; text: string } {
  const indent = /^ */.exec(bullet)?.[0].length ?? 0;
  return { level: Math.min(4, Math.floor(indent / 2)), text: bullet.trim() };
}
