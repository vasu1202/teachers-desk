import { expect, it } from "vitest";
import { paperSources } from "./batch";
import { createBlueprint } from "./logic";
const resources = [
  { id: "a", title: "Cells", content: "The nucleus controls cellular activities. Chloroplasts support photosynthesis in plant cells. The cell membrane controls movement of substances.", language: "en" as const, subject: "Science", standard: "Class 8", updatedAt: "" },
  { id: "b", title: "Water", content: "Evaporation turns water into vapour. Condensation forms water droplets in clouds. Rain returns water to the ground.", language: "en" as const, subject: "Science", standard: "Class 8", updatedAt: "" },
];
const fallback = { id: "paste", title: "Notes", content: "Pasted notes", language: "en" as const };
it("prepares each resource separately with one sample and uses edited notes", () => {
  const sources = paperSources(resources, ["a", "b", "a"], { b: resources[1]!.content + " Collection gathers water in lakes." }, fallback);
  expect(sources).toHaveLength(2);
  expect(sources[0]!.content).not.toContain("Evaporation");
  expect(sources[1]!.content).toContain("Collection");
  const sample = "One Mark 1x2=2\nTwo Marks 2x1=2";
  const papers = sources.map((source) => createBlueprint(source.content, source.title, 4, 30, "Test", source.language, sample));
  expect(papers.map((paper) => paper.questions.map((q) => q.marks))).toEqual([[1, 1, 2], [1, 1, 2]]);
  expect(papers[0]!.paper).not.toContain("Evaporation");
  expect(papers[1]!.paper).not.toContain("Chloroplasts");
});
it("keeps single-source preparation and rejects deleted resources", () => {
  expect(paperSources(resources, [], {}, fallback)).toEqual([fallback]);
  expect(() => paperSources(resources, ["gone"], {}, fallback)).toThrow("no longer available");
});
