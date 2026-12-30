// Joins the text pieces of one PDF page in reading order without gluing neighbouring words or columns together.
export interface PdfTextPiece {
  str: string;
  hasEOL?: boolean;
  width?: number;
  height?: number;
  transform?: number[];
}
export function joinPdfPieces(pieces: PdfTextPiece[]): string {
  let text = "";
  let lastEnd: number | null = null;
  let lastY: number | null = null;
  for (const piece of pieces) {
    const x = piece.transform?.[4];
    const y = piece.transform?.[5];
    const size = Math.abs(piece.height || piece.transform?.[3] || 10) || 10;
    if (piece.str && text && !/\s$/.test(text) && !/^\s/.test(piece.str)) {
      if (y !== undefined && lastY !== null && Math.abs(y - lastY) > size * 0.6) text += "\n";
      else if (x !== undefined && lastEnd !== null) {
        const gap = x - lastEnd;
        // A wide jump is a new column or table cell; a small one is a normal word space.
        if (gap > size * 1.5) text += "   ";
        else if (gap > size * 0.18) text += " ";
      }
    }
    text += piece.str;
    if (piece.hasEOL) text += "\n";
    if (piece.str.trim()) {
      if (x !== undefined) lastEnd = x + (piece.width ?? 0);
      if (y !== undefined) lastY = y;
    }
    if (piece.hasEOL) lastEnd = null;
  }
  return text.replace(/[ \t]+\n/g, "\n").trim();
}
