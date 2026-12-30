import { expect, it } from "vitest";
import { DEFAULT_FEATURE_IDS, FEATURES_CONFIG } from "./featureRegistry";
it("enables the vault, dictation and blueprint by default", () => {
  expect(DEFAULT_FEATURE_IDS).toEqual([
    "resource-vault",
    "wpm-dictation",
    "blueprint-builder",
    "presentation-studio",
    "reflective-diary",
    "companion-dictionary",
    "tet-papers",
    "subscription-cart",
    "contact-feedback",
  ]);
});
it("registers both optional lesson and diary modules", () => {
  expect(FEATURES_CONFIG.find((f) => f.id === "lesson-plan")?.defaultEnabled).toBe(false);
  expect(FEATURES_CONFIG.find((f) => f.id === "reflective-diary")?.defaultEnabled).toBe(true);
});
