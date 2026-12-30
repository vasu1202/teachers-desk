import type { Language } from "@/core/types/workspace";
export const DICTATION_LIMITS = { minWpm: 10, maxWpm: 35, minPause: 1, maxPause: 8 };
export function chunkText(text: string): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const count = Math.ceil(words.length / 8);
  const size = Math.floor(words.length / count);
  let offset = 0;
  return Array.from({ length: count }, (_, i) => {
    const length = size + (i < words.length % count ? 1 : 0);
    const chunk = words.slice(offset, offset + length).join(" ");
    offset += length;
    return chunk;
  });
}
export function withCues(text: string, language: Language | boolean): string {
  const code = language === true ? "ml" : language === false ? "en" : language;
  const regional: Record<
    string,
    { comma: string; period: string; colon: string; question: string }
  > = {
    ta: {
      comma: " காற்புள்ளி ",
      period: " முற்றுப்புள்ளி ",
      colon: " முக்காற்புள்ளி ",
      question: " கேள்விக்குறி ",
    },
    te: { comma: " కామా ", period: " పూర్ణవిరామం ", colon: " కోలన్ ", question: " ప్రశ్న గుర్తు " },
    hi: {
      comma: " अल्पविराम ",
      period: " पूर्ण विराम ",
      colon: " उपविराम ",
      question: " प्रश्न चिह्न ",
    },
    kn: {
      comma: " ಅಲ್ಪವಿರಾಮ ",
      period: " ಪೂರ್ಣವಿರಾಮ ",
      colon: " ವಿವರಣ ಚಿಹ್ನೆ ",
      question: " ಪ್ರಶ್ನಾರ್ಥಕ ಚಿಹ್ನೆ ",
    },
  };
  const cues =
    regional[code] ??
    (code === "ml"
      ? { comma: " കോമ ", period: " പൂർണ്ണവിരാമം ", colon: " കോളൻ ", question: " ചോദ്യചിഹ്നം " }
      : { comma: " comma ", period: " period ", colon: " colon ", question: " question mark " });
  return text
    .replace(/,/g, cues.comma)
    .replace(/\./g, cues.period)
    .replace(/:/g, cues.colon)
    .replace(/\?/g, cues.question);
}
/** Wait between phrases, measured from when the voice stops: exactly the chosen seconds. */
export function phraseGapMs(gapSeconds: number): number {
  const gap = Math.min(DICTATION_LIMITS.maxPause, Math.max(DICTATION_LIMITS.minPause, gapSeconds));
  return Math.round(gap * 1000);
}

export type DictationMode = "pair" | "word" | "phrase";
/** Extra writing time per letter in word-by-word mode. */
export const MS_PER_LETTER = 100;
export function splitWords(text: string): string[] {
  return text.trim().split(/\s+/).filter(Boolean);
}
export function letterCount(word: string): number {
  return Array.from(word.replace(/[\p{P}\p{S}]/gu, "")).length;
}
/** Word-by-word pause: the chosen base seconds plus 0.1 s for each letter of the word just read. */
export function wordGapMs(word: string, baseSeconds: number): number {
  return phraseGapMs(baseSeconds) + letterCount(word) * MS_PER_LETTER;
}

/** Keep the final unpaired word rather than dropping it. */
export function splitWordPairs(text: string): string[] {
  const words = splitWords(text);
  return Array.from({ length: Math.ceil(words.length / 2) }, (_, index) => words.slice(index * 2, index * 2 + 2).join(" "));
}
export function dictationGapMs(mode: DictationMode, text: string, seconds: number): number {
  return adaptiveGapMs(text, seconds);
}

/** Count writing characters, not spaces, punctuation or symbols. */
export function adaptiveGapMs(text: string, baseSeconds = 2): number {
  return Math.round(Math.min(5, Math.max(1, baseSeconds)) * 1000) + Array.from(text.replace(/[^\p{L}\p{N}\p{M}]/gu, "")).length * 500;
}
/** Tables remain structural chunks: headings and cells must never be read as pipe characters. */
export function smartReaderChunks(text: string, language: Language = "en", wordsPerChunk = 2): string[] {
  const chunks: string[] = [];
  const lines = text.split("\n");
  const labels: Record<Language, [string, string, string, string]> = {
    en: ["There is a table with", "columns", "Column", "Row"],
    ml: ["ഇവിടെ ഒരു പട്ടികയുണ്ട്", "നിരകൾ", "നിര", "വരി"],
    ta: ["இங்கே ஒரு அட்டவணை உள்ளது", "நெடுவரிசைகள்", "நெடுவரிசை", "வரிசை"],
    te: ["ఇక్కడ ఒక పట్టిక ఉంది", "నిలువు వరుసలు", "నిలువు వరుస", "వరుస"],
    hi: ["यह एक तालिका है जिसमें", "स्तंभ हैं", "स्तंभ", "पंक्ति"],
    kn: ["ಇಲ್ಲಿ ಒಂದು ಕೋಷ್ಟಕವಿದೆ", "ಅಂಕಣಗಳು", "ಅಂಕಣ", "ಸಾಲು"],
  };
  const [table, columns, column, row] = labels[language];
  const cells = (line: string) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split(/(?<!\\)\||\t/).map((cell) => cell.trim().replace(/\\\|/g, "|"));
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if ((line.includes("|") && /\|\s*:?-{3,}/.test(lines[i + 1] ?? "")) || (line.includes("\t") && (lines[i + 1] ?? "").includes("\t"))) {
      const headers = cells(line);
      chunks.push(`${table} ${headers.length} ${columns}.`);
      headers.forEach((h, j) => chunks.push(`${column} ${j + 1}: ${h || "—"}.`));
      if (line.includes("|")) i++;
      let rowNumber = 0;
      while ((lines[i + 1] ?? "").includes(line.includes("|") ? "|" : "\t")) {
        const values = cells(lines[++i] ?? ""); rowNumber++;
        chunks.push(`${row} ${rowNumber}.`);
        headers.forEach((h, j) => chunks.push(`${h || `${column} ${j + 1}`}: ${values[j] || "—"}.`));
      }
    } else if (line.includes("→") || line.includes("->")) {
      line.split(/→|->/).filter((s) => s.trim()).forEach((s, j) => chunks.push(`${j + 1}. ${s.trim()}`));
    } else if (/^#{1,6}\s/.test(line)) chunks.push(line.replace(/^#+\s*/, ""));
    else chunks.push(...boundaryChunks(line, wordsPerChunk));
  }
  return chunks;
}

/** Never combine separate sentences or lines in a writing chunk. */
export function boundaryChunks(text: string, wordsPerChunk = 2): string[] {
  const size = Math.min(5, Math.max(1, Math.floor(wordsPerChunk)));
  return text.split(/\n/).flatMap((line) => (line.match(/[^.!?।]+[.!?।]*|[.!?।]+/gu) ?? []).flatMap((sentence) => {
    const words = splitWords(sentence);
    return Array.from({ length: Math.ceil(words.length / size) }, (_, i) => words.slice(i * size, i * size + size).join(" "));
  }));
}
