import { readCanvas, renderCanvas } from "./documentCanvas";
interface DocumentSection {
  heading: string;
  body: string;
}

function isHeading(line: string): boolean {
  const text = line.trim();
  if (!text || text.length > 90) return false;
  if (/^#{1,6}\s+/.test(text) || /[:：]$/.test(text)) return true;
  if (/^\d+[.)]\s+\S+/.test(text) && text.split(/\s+/).length <= 9) return true;
  const letters = text.replace(/[^A-Za-z]/g, "");
  return letters.length > 3 && text === text.toUpperCase();
}

function cleanHeading(line: string): string {
  return line.trim().replace(/^#{1,6}\s+/, "").replace(/[:：]$/, "");
}

function splitSections(document: string): { preamble: string; sections: DocumentSection[] } {
  const lines = document.split("\n");
  const sections: DocumentSection[] = [];
  let preamble: string[] = [];
  let current: DocumentSection | null = null;
  for (const line of lines) {
    if (isHeading(line)) {
      current = { heading: cleanHeading(line), body: "" };
      sections.push(current);
    } else if (current) {
      current.body += `${line}\n`;
    } else {
      preamble.push(line);
    }
  }
  return {
    preamble: preamble.join("\n").trim(),
    sections: sections.map((s) => ({ ...s, body: s.body.trim() })),
  };
}

function words(value: string): Set<string> {
  return new Set(
    value
      .toLowerCase()
      .replace(/[^\p{L}\p{N} ]/gu, " ")
      .split(/\s+/)
      .filter((word) => word.length > 2),
  );
}

export function extractPatternHeadings(pattern: string): string[] {
  return splitSections(pattern).sections.map((section) => section.heading);
}

export function followPattern(pattern: string, generated: string): string {
  const canvas = readCanvas(pattern);
  if (canvas) return renderCanvas(canvas, generated);
  if (!pattern.trim()) return generated;
  const sample = splitSections(pattern);
  const output = splitSections(generated);
  if (!sample.sections.length) return generated;

  const available = new Set(output.sections.map((_, index) => index));
  const mapped = sample.sections.map((sampleSection) => {
    const sampleWords = words(sampleSection.heading);
    let best = -1;
    let score = 0;
    output.sections.forEach((section, index) => {
      if (!available.has(index)) return;
      const overlap = Array.from(words(section.heading)).filter((word) =>
        sampleWords.has(word),
      ).length;
      if (overlap > score) {
        best = index;
        score = overlap;
      }
    });
    if (best < 0) {
      best = Array.from(available)[0] ?? -1;
    }
    if (best >= 0) available.delete(best);
    return `${sampleSection.heading}\n${best >= 0 ? (output.sections[best]?.body ?? "") : ""}`.trim();
  });

  return [output.preamble || sample.preamble, ...mapped].filter(Boolean).join("\n\n");
}
