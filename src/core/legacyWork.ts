import type { GeneratedOutput } from "./types/workspace";
import { isLanguage } from "./languages";
// Read-only import: the original saved_work_history key is never replaced or removed.
export function readLegacyWork(raw: string | null): GeneratedOutput[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((value, index): GeneratedOutput[] => {
      if (!value || typeof value !== "object") return [];
      const row = value as Record<string, unknown>;
      if (typeof row["title"] !== "string" || typeof row["content"] !== "string") return [];
      const feature =
        typeof row["featureId"] === "string"
          ? row["featureId"]
          : typeof row["feature_id"] === "string"
            ? row["feature_id"]
            : "legacy-work";
      const date =
        typeof row["createdAt"] === "string"
          ? row["createdAt"]
          : typeof row["created_at"] === "string"
            ? row["created_at"]
            : typeof row["timestamp"] === "string"
              ? row["timestamp"]
              : new Date(0).toISOString();
      const completed = row["status"] === "completed";
      return [
        {
          id: typeof row["id"] === "string" ? row["id"] : `legacy-${index}`,
          title: row["title"],
          content: row["content"],
          language: isLanguage(row["language"]) ? row["language"] : "en",
          featureId: feature,
          status: completed ? "completed" : "in_progress",
          createdAt: date,
          updatedAt: typeof row["updatedAt"] === "string" ? row["updatedAt"] : date,
          completedAt: completed ? date : null,
        },
      ];
    });
  } catch {
    return [];
  }
}
