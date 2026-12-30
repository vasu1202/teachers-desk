export const CANVAS_PREFIX = "DOCUMENT-CANVAS-v1\n";
export type ContentKind = "Paragraph" | "Table with explanation" | "Bullet points" | "Numbered steps" | "Flowchart" | "Questions";
export interface CanvasSection { heading: string; kind: ContentKind; count: number; columns: string; explanation: string; marks: number; rule: boolean; }
export function readCanvas(pattern: string): CanvasSection[] | null {
  if (!pattern.startsWith(CANVAS_PREFIX)) return null;
  try { const parsed: unknown = JSON.parse(pattern.slice(CANVAS_PREFIX.length)); return Array.isArray(parsed) ? parsed.filter((s): s is CanvasSection => !!s && typeof s.heading === "string" && typeof s.kind === "string" && Number.isInteger(s.count) && s.count >= 1 && s.count <= 30) : null; } catch { return null; }
}
export function renderCanvas(sections: CanvasSection[], source: string): string {
  const facts = source.split(/\n+|(?<=[.!?])\s+/).map((line) => line.trim()).filter((line) => line && !/^[-|]+$/.test(line));
  let offset = 0;
  return sections.map((section) => {
    const items = facts.slice(offset, offset + section.count); offset += section.count;
    if (!items.length) items.push("[Add source content for this section]");
    let body = items.join("\n\n");
    if (section.kind === "Table with explanation") {
      const headers = section.columns.split(",").map((h) => h.trim()).filter(Boolean);
      if (!headers.length) headers.push("Item", "Explanation");
      const cell = (s: string) => s.replace(/\|/g, "\\|");
      body = `| ${headers.map(cell).join(" | ")} |\n| ${headers.map(() => "---").join(" | ")} |\n` + items.map((item, i) => `| ${headers.map((_, col) => cell(col === 0 ? String(i + 1) : col === 1 ? item : "[Review / add detail]")).join(" | ")} |`).join("\n") + `\n\nExplanation\n${items.join(" ")}${section.explanation.trim() ? `\n\nTeacher explanation\n${section.explanation.trim()}` : ""}`;
    } else if (section.kind === "Bullet points") body = items.map((s) => `• ${s}`).join("\n");
    else if (section.kind === "Numbered steps") body = items.map((s, i) => `${i + 1}. ${s}`).join("\n");
    else if (section.kind === "Flowchart") body = items.join(" → ");
    else if (section.kind === "Questions") body = items.map((s, i) => `${i + 1}. Explain: ${s} [${section.marks || 1}]`).join("\n");
    return `${section.heading}\n${section.rule ? "────────────────────────\n" : ""}${body}`;
  }).join("\n\n");
}
