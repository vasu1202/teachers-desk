import type { Language, Resource } from "@/core/types/workspace";
export interface PaperSource { id: string; title: string; content: string; language: Language }
/** A selected resource always gets its own paper; never merge chapter text. */
export function paperSources(resources: Resource[], ids: string[], edits: Record<string, string>, fallback: PaperSource): PaperSource[] {
  if (!ids.length) return [fallback];
  return [...new Set(ids)].map((id) => {
    const resource = resources.find((item) => item.id === id);
    if (!resource) throw new Error("A selected resource is no longer available. Select it again.");
    return { id, title: resource.title, content: edits[id] ?? resource.content, language: resource.language };
  });
}
