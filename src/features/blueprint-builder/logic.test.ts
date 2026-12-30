import { describe, expect, it } from "vitest";
import { createBlueprint } from "./logic";
const notes =
  "The nucleus controls cellular activities. Chloroplasts support photosynthesis in plant cells. The cell membrane controls the movement of substances.";
describe("Blueprint mark allocation", () => {
  it("calculates all three question types and exact total marks", () => {
    const result = createBlueprint(notes, "Cells", 25, 45, "Achievement Test", "en");
    expect(result.questions.reduce((s, q) => s + q.marks, 0)).toBe(25);
    expect(new Set(result.questions.map((q) => q.type))).toEqual(
      new Set(["MCQ", "Short Answer", "Essay"]),
    );
  });
  it("never overshoots any requested total", () => {
    for (let marks = 1; marks <= 100; marks++) {
      expect(createBlueprint(notes, "Cells", marks, 30, "Diagnostic Test", "en").total).toBe(marks);
    }
  });
  it("provides an answer matching each MCQ option", () => {
    for (const q of createBlueprint(
      notes,
      "Cells",
      25,
      45,
      "Achievement Test",
      "en",
    ).questions.filter((q) => q.type === "MCQ")) {
      const index = q.answer.charCodeAt(0) - 65;
      expect(q.options[index]).toBe(q.answer.slice(3));
    }
  });
  it("supports Malayalam source and paper text", () => {
    const r = createBlueprint(
      "കോശം ജീവന്റെ അടിസ്ഥാന ഘടനാപരവും പ്രവർത്തനപരവുമായ ഘടകമാണ്. മർമ്മം കോശത്തിന്റെ പ്രവർത്തനങ്ങളെ നിയന്ത്രിക്കുന്നു.",
      "കോശം",
      10,
      20,
      "Achievement Test",
      "ml",
    );
    expect(r.total).toBe(10);
    expect(r.paper).toContain("ശരിയായ പ്രസ്താവന തിരഞ്ഞെടുക്കുക");
    expect(r.paper).not.toContain("വിട്ടുപോയ പദം");
  });
});
