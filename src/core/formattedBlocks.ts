export type DocBlock =
  | { kind: "text"; lines: string[] }
  | { kind: "table"; headers: string[]; rows: string[][] };

const isSeparator = (line: string) => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(line);
const cells = (line: string) =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim().replace(/\\\|/g, "|"));

/** Splits a document into plain text and real tables, so pipe rows never show as raw text. */
export function parseDocBlocks(text: string): DocBlock[] {
  const lines = text.split("\n");
  const blocks: DocBlock[] = [];
  let pending: string[] = [];
  const flush = () => {
    if (pending.length) blocks.push({ kind: "text", lines: pending });
    pending = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (line.includes("|") && isSeparator(lines[i + 1] ?? "")) {
      flush();
      const headers = cells(line);
      const rows: string[][] = [];
      i++;
      while ((lines[i + 1] ?? "").includes("|") && (lines[i + 1] ?? "").trim()) {
        const row = cells(lines[++i] ?? "");
        rows.push(headers.map((_, index) => row[index] ?? ""));
      }
      blocks.push({ kind: "table", headers, rows });
    } else pending.push(line);
  }
  flush();
  return blocks;
}

/** Builds the same layout as plain page elements, for printing. */
export function docBlocksToElement(text: string): HTMLElement {
  const root = document.createElement("div");
  root.className = "formatted-doc";
  for (const block of parseDocBlocks(text)) {
    if (block.kind === "text") {
      const pre = document.createElement("pre");
      pre.textContent = block.lines.join("\n");
      root.append(pre);
    } else {
      const table = document.createElement("table");
      table.className = "doc-table";
      const head = table.createTHead().insertRow();
      for (const header of block.headers) {
        const th = document.createElement("th");
        th.textContent = header;
        head.append(th);
      }
      const body = table.createTBody();
      for (const row of block.rows) {
        const tr = body.insertRow();
        for (const value of row) tr.insertCell().textContent = value;
      }
      root.append(table);
    }
  }
  return root;
}
