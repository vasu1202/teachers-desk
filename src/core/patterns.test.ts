import { describe, expect, it } from "vitest";
import { extractPatternHeadings, followPattern } from "./patterns";

describe("Reusable sample patterns", () => {
  it("keeps the sample's section headings and order", () => {
    const pattern = "MY LESSON\n\nOBJECTIVES:\nSample text\n\nINTRODUCTION:\nSample introduction\n\nFOLLOW-UP:\nSample homework";
    const generated = "LESSON PLAN\nCells\n\nLEARNING OUTCOMES\nIdentify cell parts.\n\nINTRODUCTION (5 min)\nShow a cell diagram.\n\nFOLLOW-UP\nDraw a cell.";
    const result = followPattern(pattern, generated);
    expect(result).toContain("OBJECTIVES\nIdentify cell parts.");
    expect(result.indexOf("OBJECTIVES")).toBeLessThan(result.indexOf("INTRODUCTION"));
    expect(result.indexOf("INTRODUCTION")).toBeLessThan(result.indexOf("FOLLOW-UP"));
  });
  it("does not copy the sample body's text into generated work", () => {
    const result = followPattern("PATTERN\n\nINTRODUCTION:\nSample-only wording", "LESSON PLAN\n\nINTRODUCTION (5 min)\nShow a diagram.");
    expect(result).not.toContain("Sample-only wording");
    expect(result).toContain("Show a diagram.");
  });
  it("leaves output unchanged when no structured headings are detected", () => {
    expect(followPattern("A short note", "LEARNING OUTCOMES\nIdentify cells.")).toBe("LEARNING OUTCOMES\nIdentify cells.");
    expect(extractPatternHeadings("A short note")).toEqual([]);
  });
});
