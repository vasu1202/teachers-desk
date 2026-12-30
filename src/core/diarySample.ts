import { extractPatternHeadings } from "./patterns";
export function diaryFields(sample: string): string[] {
  const marked = extractPatternHeadings(sample).filter((h) => !/diary|date|name|title/i.test(h));
  if (marked.length) return [...new Set(marked)];
  return [...new Set(sample.split("\n").map((line) => line.trim()).filter((line) => line && line.length <= 70 && !/[.!?]$/.test(line) && !/diary|^date|^name|^title|^[-|─]+$/i.test(line)).map((line) => line.replace(/[:：]$/, "")))];
}
