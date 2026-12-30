import { describe, expect, it } from "vitest";
import { createPresentation, presentationToText } from "./logic";

const source =
  "Cells are the basic unit of life. The membrane controls movement. The nucleus controls cell activities. Plant cells have chloroplasts.";

describe("Presentation Studio", () => {
  it("varies slide framing and teaching notes on repeated sources", () => {
    const first = createPresentation(source, "Cells", "en", "", 0);
    const second = createPresentation(source, "Cells", "en", "", 1);
    expect(first.map((slide) => slide.notes)).not.toEqual(second.map((slide) => slide.notes));
    expect(second.flatMap((slide) => slide.bullets)).toContain("Cells are the basic unit of life.");
  });
  it("turns source notes into slides without losing the source ideas", () => {
    const slides = createPresentation(source, "Cells", "en");
    expect(slides.length).toBeGreaterThanOrEqual(6);
    const text = presentationToText(slides);
    expect(text).toContain("Cells are the basic unit of life.");
    expect(text).toContain("The nucleus controls cell activities.");
  });
  it("creates matching teaching notes with every required teaching cue", () => {
    for (const slide of createPresentation(source, "Cells", "en")) {
      expect(slide.notes).toContain("LESSON HOOK / INTRO");
      expect(slide.notes).toContain("EXPLANATION POINTS");
      expect(slide.notes).toContain("BOARD / ACTIVITY PROMPT");
      expect(slide.notes).toContain("CHECKING FOR UNDERSTANDING");
      expect(slide.notes).toContain("SUMMARY");
    }
  });
  it("uses sample-pattern headings as slide titles", () => {
    const slides = createPresentation(
      source,
      "Cells",
      "en",
      "PATTERN\n\nCELL STRUCTURE:\nExample\n\nCELL FUNCTIONS:\nExample",
    );
    expect(slides).toHaveLength(3);
    expect(slides.every((slide) => !slide.bullets.includes("Example"))).toBe(true);
  });
  it("keeps a sample deck's slide count, structural titles and exact bullet levels", () => {
    const sample = [
      "Slide 1: Photosynthesis",
      "- Plants make food",
      "",
      "Slide 2: Learning objectives",
      "- Name the raw materials",
      "  - Water",
      "    - From roots",
      "- State the products",
      "",
      "Slide 3: Summary",
      "- Recap",
    ].join("\n");
    const slides = createPresentation(source, "Cells", "en", sample);
    expect(slides).toHaveLength(3);
    expect(slides[1]?.title).toBe("Learning objectives");
    expect(slides[2]?.title).toBe("Summary");
    expect(slides[1]?.bullets.map((bullet) => /^ */.exec(bullet)?.[0].length)).toEqual([0, 2, 4, 0]);
    expect(slides.flatMap((slide) => slide.bullets).join(" ")).not.toMatch(/Plants make food|From roots/);
  });
  it("supports Malayalam slide and teaching-note labels", () => {
    const slides = createPresentation(
      "കോശം ജീവന്റെ അടിസ്ഥാന ഘടകമാണ്. കോശസ്തരം പദാർത്ഥങ്ങളുടെ സഞ്ചാരം നിയന്ത്രിക്കുന്നു.",
      "കോശം",
      "ml",
    );
    expect(presentationToText(slides)).toContain("ആമുഖം");
    expect(presentationToText(slides)).toContain("മനസ്സിലാക്കൽ പരിശോധന");
  });
});
