import { paperBlocks } from "./PaperDocument";

export const PAGE_WIDTH = 794;
export const PAGE_HEIGHT = 1123;
export const PAGE_MARGIN = 48;
export const MIN_BOX_WIDTH = 140;
export const MIN_BOX_HEIGHT = 36;

export type CanvasBoxKind = "title" | "meta" | "section" | "question" | "text";

export interface CanvasBox {
  id: string;
  kind: CanvasBoxKind;
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
}

function estimateHeight(text: string, width: number, kind: CanvasBoxKind): number {
  const charsPerLine = Math.max(18, Math.floor((width - 20) / (kind === "title" ? 11 : 8.2)));
  const lineHeight = kind === "title" ? 28 : kind === "section" ? 24 : 21;
  const lines = text
    .split("\n")
    .reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / charsPerLine)), 0);
  return Math.max(MIN_BOX_HEIGHT, lines * lineHeight + (kind === "title" ? 16 : 14));
}

export function clampBox(box: CanvasBox, pageWidth = PAGE_WIDTH): CanvasBox {
  const w = Math.max(MIN_BOX_WIDTH, Math.min(pageWidth - 24, Math.round(box.w)));
  const x = Math.max(12, Math.min(pageWidth - w - 12, Math.round(box.x)));
  const y = Math.max(12, Math.round(box.y));
  const h = Math.max(MIN_BOX_HEIGHT, Math.round(box.h));
  return { ...box, x, y, w, h };
}

/** Converts plain document or question-paper text into movable A4 text boxes. */
export function textToBoxes(text: string): CanvasBox[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const blocks = paperBlocks(trimmed);
  const fullWidth = PAGE_WIDTH - PAGE_MARGIN * 2;
  const boxes: CanvasBox[] = [];
  let y = PAGE_MARGIN;

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    if (!block || block.kind === "gap") continue;
    let kind: CanvasBoxKind = "text";
    let content = "";
    if (block.kind === "title") {
      kind = "title";
      content = block.text;
    } else if (block.kind === "meta") {
      kind = "meta";
      content = block.right ? `${block.left}    ${block.right}` : block.left;
    } else if (block.kind === "section") {
      kind = "section";
      content = block.text;
    } else if (block.kind === "question") {
      kind = "question";
      content = `${block.number} ${block.text}`;
      // Attach immediately following option rows to the same question box so they move together.
      while (blocks[i + 1]?.kind === "options") {
        i++;
        const next = blocks[i];
        if (next && next.kind === "options") content += `\n  ${next.items.join("   ")}`;
      }
    } else if (block.kind === "options") {
      kind = "text";
      content = block.items.join("   ");
    } else {
      kind = "text";
      content = block.text;
    }
    const h = estimateHeight(content, fullWidth, kind);
    boxes.push({
      id: `box-${boxes.length + 1}`,
      kind,
      x: PAGE_MARGIN,
      y,
      w: fullWidth,
      h,
      text: content,
    });
    y += h + (kind === "title" || kind === "section" ? 14 : 10);
  }
  return boxes;
}

/** Serializes boxes in visual reading order (top-to-bottom, left-to-right). */
export function boxesToText(boxes: CanvasBox[]): string {
  return [...boxes]
    .sort((a, b) => (Math.abs(a.y - b.y) > 14 ? a.y - b.y : a.x - b.x))
    .map((box) => box.text.trimEnd())
    .filter((line) => line.length > 0)
    .join("\n\n");
}

/** Reflows boxes cleanly within page margins with even spacing and no overlaps. */
export function tidyBoxes(boxes: CanvasBox[]): CanvasBox[] {
  const fullWidth = PAGE_WIDTH - PAGE_MARGIN * 2;
  const ordered = [...boxes].sort((a, b) => (Math.abs(a.y - b.y) > 14 ? a.y - b.y : a.x - b.x));
  let y = PAGE_MARGIN;
  return ordered.map((box) => {
    const h = estimateHeight(box.text, fullWidth, box.kind);
    const next: CanvasBox = { ...box, x: PAGE_MARGIN, y, w: fullWidth, h };
    y += h + (box.kind === "title" || box.kind === "section" ? 14 : 10);
    return next;
  });
}

export function pageContentHeight(boxes: CanvasBox[]): number {
  const bottom = boxes.reduce((max, box) => Math.max(max, box.y + box.h + PAGE_MARGIN), PAGE_HEIGHT);
  return Math.max(PAGE_HEIGHT, bottom);
}