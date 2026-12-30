import { expect, it } from "vitest";
import { readLegacyWork } from "./legacyWork";
it("imports existing saved_work_history without changing its records", () => {
  const original = JSON.stringify([
    {
      id: "old-1",
      title: "Tamil lesson",
      content: "பாடம்",
      feature_id: "lesson-plan",
      language: "ta",
      status: "completed",
      created_at: "2026-12-01",
    },
  ]);
  const restored = readLegacyWork(original);
  expect(restored[0]?.id).toBe("old-1");
  expect(restored[0]?.content).toBe("பாடம்");
  expect(restored[0]?.language).toBe("ta");
  expect(restored[0]?.status).toBe("completed");
  expect(JSON.parse(original)[0].created_at).toBe("2026-12-01");
});
