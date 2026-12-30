import { Fragment } from "react";

// Renders a question paper's plain text as a printed exam sheet: centred title, two-column
// header details, ruled section headings, bold question numbers and option grids.

const HEADER_LABEL =
  /(?:^|\s)((?:Total|Max(?:imum)?\.?)\s+(?:Marks|Questions|Score)|Total|Marks|Time|Duration|Class|Std\.?|Standard|Subject|Date|Name|Roll\s*No\.?|Register\s*No\.?|Division|School|Term|Exam(?:ination)?)\s*[:：]/gi;
const QUESTION = /^((?:Q\.?\s*)?\d{1,3}\s*[.)])\s+(.*)$/i;
const OPTION_START = /^\(?[a-h]\)\s+/i;
const SECTION = /\d\s*[×x*]\s*\d|\bmarks?\b|\bsection\b|\bpart\s+[a-z0-9]\b|^answer\b/i;

type Block =
  | { kind: "title"; text: string }
  | { kind: "meta"; left: string; right: string }
  | { kind: "section"; text: string }
  | { kind: "question"; indent: number; number: string; text: string }
  | { kind: "options"; indent: number; items: string[] }
  | { kind: "text"; indent: number; text: string }
  | { kind: "gap" };

function splitHeader(text: string): [string, string] | null {
  const tabbed = text.split(/\t+|\s{3,}/).filter(Boolean);
  if (tabbed.length === 2 && tabbed.every((part) => /[:：]/.test(part)))
    return [tabbed[0] ?? "", tabbed[1] ?? ""];
  const starts = Array.from(text.matchAll(HEADER_LABEL)).map(
    (match) => (match.index ?? 0) + (match[0].length - match[0].trimStart().length),
  );
  if (starts.length !== 2 || starts[0] !== 0) return null;
  const at = starts[1] ?? 0;
  return [text.slice(0, at).trim(), text.slice(at).trim()];
}

export function paperBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  let seenQuestion = false;
  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    const expanded = raw.replace(/\t/g, "    ");
    const indent = (/^ */.exec(expanded)?.[0].length ?? 0);
    const line = expanded.trim();
    if (!line) {
      if (blocks.length && blocks[blocks.length - 1]?.kind !== "gap") blocks.push({ kind: "gap" });
      continue;
    }
    if (!blocks.some((block) => block.kind !== "gap")) {
      blocks.push({ kind: "title", text: line });
      continue;
    }
    const question = QUESTION.exec(line);
    if (question) {
      seenQuestion = true;
      blocks.push({ kind: "question", indent, number: question[1] ?? "", text: question[2] ?? "" });
      continue;
    }
    if (OPTION_START.test(line) || /^[A-D][.)]\s+/.test(line)) {
      const items = line.split(/\s+(?=\(?[a-h]\)\s)/i).map((item) => item.trim()).filter(Boolean);
      blocks.push({ kind: "options", indent, items });
      continue;
    }
    const header = !seenQuestion ? splitHeader(line) : null;
    if (header) {
      blocks.push({ kind: "meta", left: header[0], right: header[1] });
      continue;
    }
    if (line.length <= 90 && SECTION.test(line) && !/[.?]$/.test(line)) {
      blocks.push({ kind: "section", text: line });
      continue;
    }
    if (!seenQuestion && /^[^:：]{2,30}[:：]\s*\S/.test(line) && line.length <= 60) {
      blocks.push({ kind: "meta", left: line, right: "" });
      continue;
    }
    blocks.push({ kind: "text", indent, text: line });
  }
  // Consecutive single-option lines (A. … B. …) are joined into one grid.
  const merged: Block[] = [];
  for (const block of blocks) {
    const last = merged[merged.length - 1];
    if (block.kind === "options" && last?.kind === "options" && last.items.length === 1 && block.items.length === 1 && last.indent === block.indent)
      last.items.push(...block.items);
    else merged.push(block);
  }
  return merged;
}

export function PaperDocument({ text }: { text: string }) {
  const blocks = paperBlocks(text);
  const firstSection = blocks.findIndex((block) => block.kind === "section" || block.kind === "question");
  return (
    <article className="paper-document">
      {blocks.map((block, index) => {
        const rule = index === firstSection && blocks.slice(0, index).some((item) => item.kind === "meta") ? <hr className="paper-rule" /> : null;
        const pad = "indent" in block ? { paddingInlineStart: `${block.indent * 0.45}em` } : undefined;
        const node = (() => {
          switch (block.kind) {
            case "title":
              return <h2 className="paper-title">{block.text}</h2>;
            case "meta":
              return (
                <div className="paper-meta">
                  <span>{block.left}</span>
                  <span>{block.right}</span>
                </div>
              );
            case "section":
              return <h3 className="paper-section">{block.text}</h3>;
            case "question":
              return (
                <p className="paper-question" style={pad}>
                  <b>{block.number}</b> {block.text}
                </p>
              );
            case "options":
              return (
                <div
                  className="paper-options"
                  style={{ ...pad, gridTemplateColumns: `repeat(${Math.min(2, block.items.length) || 1}, minmax(0, 1fr))` }}
                >
                  {block.items.map((item, itemIndex) => (
                    <span key={itemIndex}>{item}</span>
                  ))}
                </div>
              );
            case "text":
              return (
                <p className="paper-text" style={pad}>
                  {block.text}
                </p>
              );
            default:
              return null;
          }
        })();
        return (
          <Fragment key={index}>
            {rule}
            {node}
          </Fragment>
        );
      })}
    </article>
  );
}
