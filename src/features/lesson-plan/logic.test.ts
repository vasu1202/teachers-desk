import { expect, it } from "vitest";
import { createLessonPlan } from "./logic";
it("changes hooks, activities and checks on identical material", () => {
  const source =
    "Citizens elect representatives to govern. Elections allow people to choose their leaders.";
  const first = createLessonPlan(source, "Democracy", "Social Science", "Class 8", 40, "en", "", 0);
  const second = createLessonPlan(
    source,
    "Democracy",
    "Social Science",
    "Class 8",
    40,
    "en",
    "",
    1,
  );
  expect(first).not.toEqual(second);
  expect(first).toContain("Citizens elect representatives to govern");
  expect(second).toContain("Citizens elect representatives to govern");
});
