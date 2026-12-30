import { expect, it } from "vitest";
import { LANGUAGES, detectLanguage } from "./languages";
import { createLessonPlan } from "@/features/lesson-plan/logic";
import { createPresentation } from "@/features/presentation-studio/logic";
import { parseWorkspaceBackup } from "./useWorkspace";
it("supports the six requested languages in backup, generation and regional voices", () => {
  expect(LANGUAGES.map((language) => language.id)).toEqual(["en", "ml", "ta", "te", "hi", "kn"]);
  for (const language of LANGUAGES) {
    const resource = {
      id: language.id,
      language: language.id,
      title: "Notes",
      subject: "Teaching",
      standard: "Class 8",
      content: "Learning develops through classroom activities.",
    };
    const restored = parseWorkspaceBackup(
      JSON.stringify({ resources: [resource], outputs: [], enabledFeatureIds: [] }),
      [],
    );
    expect(restored.resources[0]?.language).toBe(language.id);
    expect(createPresentation(resource.content, "Teaching", language.id)[0]?.language).toBe(
      language.id,
    );
    expect(language.speech).toBe(`${language.id}-IN`);
    if (language.id !== "en")
      expect(
        detectLanguage(
          createLessonPlan(resource.content, "Teaching", "Subject", "Class 8", 40, language.id),
        ),
      ).toBe(language.id);
  }
});
