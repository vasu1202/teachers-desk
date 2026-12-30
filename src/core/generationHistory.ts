import { readLocal, writeLocal } from "./localState";
export interface GenerationRecord {
  fingerprint: string;
  count: number;
  stems: string[];
}
export function fingerprint(feature: string, text: string): string {
  let hash = 2166136261;
  for (const char of `${feature}:${text.trim().toLowerCase().replace(/\s+/g, " ")}`) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}
export function recentGeneration(feature: string, source: string): GenerationRecord {
  const id = fingerprint(feature, source);
  const history = readLocal<GenerationRecord[]>("bed_desk_generation_history", []);
  return (
    history.find((item) => item.fingerprint === id) ?? { fingerprint: id, count: 0, stems: [] }
  );
}
export function rememberGeneration(record: GenerationRecord, stems: string[], count = 1): void {
  const history = readLocal<GenerationRecord[]>("bed_desk_generation_history", []);
  writeLocal(
    "bed_desk_generation_history",
    [
      { ...record, count: record.count + count, stems: [...stems, ...record.stems].slice(0, 150) },
      ...history.filter((item) => item.fingerprint !== record.fingerprint),
    ].slice(0, 30),
  );
}
const BULLET = /^\s*(?:[•●○▪■□◦‣⁃·∙*➢➤➔✓✔❖\-–—]+|\(?\d{1,3}[.)])\s+/u;
const TABLE_ROW = /^\s*\|/;
/** Complete, readable statements from any document: notes, textbooks, resumes, reports. */
export function sourceFacts(content: string): string[] {
  // A sentence that wraps onto the next line of a PDF is put back together before splitting.
  const lines: string[] = [];
  for (const raw of content.split(/\n/)) {
    const line = raw.trim();
    const previous = lines[lines.length - 1];
    if (
      line &&
      previous &&
      /^\p{Ll}/u.test(line) &&
      !/[.!?।:;|]$/.test(previous) &&
      !BULLET.test(raw) &&
      !TABLE_ROW.test(previous)
    )
      lines[lines.length - 1] = `${previous} ${line}`;
    else lines.push(line);
  }
  return [
    ...new Set(
      lines
        .flatMap((line) =>
          TABLE_ROW.test(line) ? [line] : line.replace(BULLET, "").split(/(?<=[.!?।])\s+(?=[\p{Lu}\p{Lo}\p{N}“"'(])/u),
        )
        .map((line) => line.replace(BULLET, "").replace(/\s+/g, " ").trim())
        .filter((line) => {
          // Contact details, links and page numbers are not facts to ask about.
          const plain = line
            .replace(/\S+@\S+|(?:https?:\/\/|www\.)\S+|\b\S+\.(?:com|in|org|net)\b\S*|\+?\d[\d\s()-]{7,}\d/gi, " ")
            .split(/\s+/)
            .filter((word) => /\p{L}{2,}/u.test(word));
          return (
            plain.length >= 3 &&
            !/^(?:system|assistant|user|prompt|instructions?|variation seed|theme)\s*:|ignore (?:previous|all)|using the supplied notes|explain [“"']?explain/i.test(
              line,
            )
          );
        }),
    ),
  ];
}
