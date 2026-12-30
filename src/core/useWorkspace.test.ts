import { describe, expect, it } from "vitest";
import { parseWorkspaceBackup } from "./useWorkspace";

const validBackup = {
  resources: [{ id: "r1", title: "Cells", subject: "Natural Science", standard: "Class 8", language: "en", content: "Cell notes", updatedAt: "2026-12-01" }],
  outputs: [{ id: "o1", title: "Cell lesson", featureId: "lesson-plan", language: "en", content: "Lesson", status: "completed", createdAt: "2026-12-01", updatedAt: "2026-12-02", completedAt: "2026-12-02" }],
  patterns: [],
  drafts: {},
  enabledFeatureIds: ["lesson-plan"],
};

describe("Safe workspace backups", () => {
  it("restores custom-named completed work", () => {
    const restored = parseWorkspaceBackup(JSON.stringify(validBackup), ["resource-vault"]);
    expect(restored.outputs[0]?.title).toBe("Cell lesson");
    expect(restored.outputs[0]?.status).toBe("completed");
    expect(restored.enabledFeatureIds).toEqual(["resource-vault", "lesson-plan"]);
  });
  it("rejects backups containing embedded binary data", () => {
    const unsafe = { ...validBackup, resources: [{ ...validBackup.resources[0], base64: "AAEC" }] };
    expect(() => parseWorkspaceBackup(JSON.stringify(unsafe), [])).toThrow("not a valid");
  });
  it("rejects malformed backup data", () => {
    expect(() => parseWorkspaceBackup('{"resources":"wrong"}', [])).toThrow("not a valid");
  });
});
