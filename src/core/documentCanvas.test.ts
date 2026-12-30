import { describe, expect, it } from "vitest";
import { CANVAS_PREFIX, readCanvas, renderCanvas, type CanvasSection } from "./documentCanvas";
import { diaryFields } from "./diarySample";
import { sameWork } from "./useWorkspace";
import { parseSampleStructure } from "@/features/blueprint-builder/logic";
const section: CanvasSection = { heading: "Observations", kind: "Table with explanation", count: 2, columns: "Item, Explanation", explanation: "Discuss both observations.", marks: 2, rule: true };
describe("document canvas and history", () => {
  it("keeps headings, table columns, lines and full explanation", () => {
    const result = renderCanvas([section], "Plants need light. Roots absorb water.");
    expect(result).toContain("Observations\n────────────────────────");
    expect(result).toContain("| Item | Explanation |");
    expect(result).toContain("| 1 | Plants need light. |");
    expect(result).toContain("Discuss both observations.");
  });
  it("uses the question counts and mark weights from a canvas", () => {
    const pattern = CANVAS_PREFIX + JSON.stringify([{ ...section, kind: "Questions", count: 4, marks: 2 }]);
    expect(parseSampleStructure(pattern)?.total).toBe(8);
    expect(readCanvas(pattern)?.[0]?.heading).toBe("Observations");
  });
  it("uses sample headings instead of fixed diary fields", () => { expect(diaryFields("REFLECTIVE DIARY\nTeaching experiences:\nSample text.\nSelf assessment:\nSample sentence.")).toEqual(["Teaching experiences", "Self assessment"]); });
  it("deduplicates identical work without merging different tools or content", () => {
    const work = { title: " Lesson ", content: "Notes", featureId: "lesson-plan" };
    expect(sameWork(work, { ...work, title: "lesson" })).toBe(true);
    expect(sameWork(work, { ...work, content: "New notes" })).toBe(false);
    expect(sameWork(work, { ...work, featureId: "reflective-diary" })).toBe(false);
  });
});
