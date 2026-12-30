import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { createPresentation } from "./logic";
import { buildPresentationBlob, readPptxSample, safeXmlText } from "./pptx";

describe("PowerPoint package integrity", () => {
  it("escapes regional speaker notes and strips invalid XML characters", async () => {
    const text = "தமிழ் తెలుగు हिन्दी ಕನ್ನಡ മലയാളം & < > \u0000\uD800";
    expect(safeXmlText(text)).not.toContain("\u0000");
    expect(safeXmlText(text)).not.toContain("\uD800");
    const blob = await buildPresentationBlob(text, [
      { id: "one", title: text, bullets: [text], notes: text },
    ]);
    const zip = await JSZip.loadAsync(blob);
    const xml = await zip.file("ppt/notesSlides/notesSlide1.xml")?.async("string");
    expect(xml).toContain("&amp;");
    expect(xml).not.toContain("\u0000");
    expect(xml).toContain("தமிழ்");
  });
  it("exports slides with notes and no references to missing slide masters", async () => {
    const slides = createPresentation(
      "Cells are alive. Membranes control movement. Nuclei control activities. Chloroplasts make food.",
      "Cells",
      "en",
    );
    const blob = await buildPresentationBlob("Cells", slides);
    const zip = await JSZip.loadAsync(blob);
    const contentTypes = await zip.file("[Content_Types].xml")?.async("string");
    expect(contentTypes).toBeTruthy();
    const overrides = Array.from((contentTypes ?? "").matchAll(/<Override\b[^>]*\/>/g));
    for (const match of overrides) {
      const partName = /PartName="([^"]+)"/.exec(match[0])?.[1];
      if (partName) expect(zip.file(partName.replace(/^\//, ""))).not.toBeNull();
    }
    expect(zip.file("ppt/notesSlides/notesSlide1.xml")).not.toBeNull();
  });

  it("places the notes master before the slide list as required", async () => {
    const slides = createPresentation(
      "Cells are alive. Membranes control movement.",
      "Cells",
      "en",
    );
    const blob = await buildPresentationBlob("Cells", slides);
    const zip = await JSZip.loadAsync(blob);
    const xml = await zip.file("ppt/presentation.xml")?.async("string");
    expect(xml).toBeTruthy();
    expect(xml?.indexOf("notesMasterIdLst")).toBeLessThan(xml?.indexOf("sldIdLst") ?? -1);
  });
  it("keeps nested bullet levels and the sample's colours when re-read as a sample", async () => {
    const palette = { background: "FFF8EE", foreground: "1F2937", accent: "B45309" };
    const blob = await buildPresentationBlob(
      "Deck\r\nTitle\u0007",
      [{ id: "a", title: "Ideas", bullets: ["Top", "  Nested", "    Deeper"], notes: "Line\r\nTwo\u000b" }],
      "warm-editorial",
      palette,
    );
    expect(blob.size).toBeGreaterThan(0);
    const zip = await JSZip.loadAsync(blob);
    const slideXml = (await zip.file("ppt/slides/slide1.xml")?.async("string")) ?? "";
    expect(slideXml).toContain('lvl="1"');
    expect(slideXml).toContain('lvl="2"');
    expect(slideXml).toContain("B45309");
    const notes = (await zip.file("ppt/notesSlides/notesSlide1.xml")?.async("string")) ?? "";
    expect(notes).not.toMatch(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/);
    const sample = await readPptxSample(new File([blob], "sample.pptx"));
    const levels = sample.slides[0]?.bullets.filter((bullet) => /Top|Nested|Deeper/.test(bullet.text)).map((bullet) => bullet.level);
    expect(levels).toEqual([0, 1, 2]);
  });
});
