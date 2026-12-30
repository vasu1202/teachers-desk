import { describe, expect, it } from "vitest";
import { joinPdfPieces } from "./pdfText";
import { sourceFacts } from "./generationHistory";

const piece = (str: string, x: number, y: number, width: number, hasEOL = false) => ({
  str,
  hasEOL,
  width,
  height: 10,
  transform: [10, 0, 0, 10, x, y],
});

describe("reading PDF text", () => {
  it("keeps neighbouring words and columns apart", () => {
    const text = joinPdfPieces([
      piece("Software", 10, 700, 40),
      piece("Engineer", 53, 700, 40),
      piece("2019", 300, 700, 20, true),
      piece("Chennai", 10, 686, 35),
    ]);
    expect(text).toBe("Software Engineer   2019\nChennai");
  });
  it("does not split a word drawn in two touching pieces", () => {
    expect(joinPdfPieces([piece("Teach", 10, 700, 25), piece("ing", 35, 700, 15)])).toBe("Teaching");
  });
});

describe("facts from any document", () => {
  const resume = [
    "Priya Nair",
    "priya.nair@example.com | +91 98765 43210 | https://linkedin.com/in/priya",
    "• Taught mathematics to 120 students in",
    "classes eight and nine for two years.",
    "- Led the school science club and organised three exhibitions",
    "2. Completed B.Ed. from Calicut University in 2021",
  ].join("\n");
  it("removes bullet and number marks", () => {
    const facts = sourceFacts(resume);
    expect(facts).toContain("Led the school science club and organised three exhibitions");
    expect(facts).toContain("Completed B.Ed. from Calicut University in 2021");
    expect(facts.some((line) => /^[•\-\d]/.test(line))).toBe(false);
  });
  it("joins a sentence that wraps onto the next line", () => {
    expect(sourceFacts(resume)).toContain(
      "Taught mathematics to 120 students in classes eight and nine for two years.",
    );
  });
  it("leaves out contact lines", () => {
    expect(sourceFacts(resume).some((line) => /@|linkedin|98765/.test(line))).toBe(false);
  });
});
