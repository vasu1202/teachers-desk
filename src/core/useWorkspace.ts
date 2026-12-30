import { useEffect, useState } from "react";
import { SAMPLES } from "./samples";
import { canSaveResource } from "@/app/config";
import { isLanguage } from "./languages";
import { readLegacyWork } from "./legacyWork";
import type {
  FeatureDraft,
  GeneratedOutput,
  Resource,
  SavedPattern,
  Workspace,
  WorkspaceData,
} from "./types/workspace";

export const STORAGE_KEY = "bed-desk-workspace-v1";
export const MAX_STORAGE_BYTES = 4_500_000;
export const LOCAL_BACKUP_KEYS = [
  "bed_desk_language",
  "saved_work_history",
  "bed_desk_dictionary_history",
  "bed_desk_reminders",
  "bed_desk_feedback_logs",
  "bed_desk_free_usage",
  "bed_desk_subscription_cart",
  "bed_desk_generation_history",
];

const initialData = (): WorkspaceData => ({
  resources: SAMPLES,
  outputs: [],
  patterns: [],
  drafts: {},
  enabledFeatureIds: [],
});

export function useWorkspace(defaultIds: string[], accountId?: string): Workspace {
  const storageKey = accountId ? `${STORAGE_KEY}:${accountId}` : STORAGE_KEY;
  const [data, setData] = useState<WorkspaceData>(() => ({
    ...initialData(),
    enabledFeatureIds: defaultIds,
  }));
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [canPersist, setCanPersist] = useState(false);

  useEffect(() => {
    try {
      let raw = localStorage.getItem(storageKey);
      if (accountId && !raw && !localStorage.getItem(`${STORAGE_KEY}:legacy-owner`)) {
        raw = localStorage.getItem(STORAGE_KEY);
        localStorage.setItem(`${STORAGE_KEY}:legacy-owner`, accountId);
      }
      if (raw) {
        if (new TextEncoder().encode(raw).length > MAX_STORAGE_BYTES) {
          throw new Error("oversized");
        }
        const value: unknown = JSON.parse(raw);
        if (isWorkspace(value)) {
          const normalized = normalizeWorkspace(value, defaultIds);
          normalized.outputs = mergeById(
            normalized.outputs,
            accountId && localStorage.getItem(`${STORAGE_KEY}:legacy-owner`) !== accountId ? [] : readLegacyWork(localStorage.getItem("saved_work_history")),
          );
          setData(normalized);
          setCanPersist(true);
        } else
          setStorageError(
            "Saved workspace could not be read. The original stored data has been preserved.",
          );
      } else {
        setData((current) => ({
          ...current,
          outputs: mergeById(
            current.outputs,
            accountId && localStorage.getItem(`${STORAGE_KEY}:legacy-owner`) !== accountId ? [] : readLegacyWork(localStorage.getItem("saved_work_history")),
          ),
        }));
        setCanPersist(true);
      }
    } catch {
      setStorageError("Browser storage is unavailable or too large. Export important work first.");
    }
    setReady(true);
  }, [defaultIds, storageKey]);

  useEffect(() => {
    if (!ready || !canPersist) return;
    try {
      const serialized = JSON.stringify(data);
      if (new TextEncoder().encode(serialized).length > MAX_STORAGE_BYTES) {
        throw new Error("Workspace exceeds safe browser storage size");
      }
      localStorage.setItem(storageKey, serialized);
      setStorageError("");
    } catch {
      setStorageError(
        "Your browser could not save this workspace. Export a JSON backup and remove unused work before closing this tab.",
      );
    }
  }, [data, ready, canPersist, storageKey]);

  const saveResource = (resource: Resource) => {
    if (!canSaveResource(data.resources, resource)) {
      setStorageError("The vault is full: manage resources or add an external link.");
      return false;
    }
    setData((d) => ({
      ...d,
      resources: !canSaveResource(d.resources, resource)
        ? d.resources
        : d.resources.some((r) => r.id === resource.id)
          ? d.resources.map((r) => (r.id === resource.id ? resource : r))
          : [resource, ...d.resources],
    }));
    return true;
  };

  const deleteResource = (id: string) =>
    setData((d) => ({ ...d, resources: d.resources.filter((r) => r.id !== id) }));

  const clearSamples = () =>
    setData((d) => ({ ...d, resources: d.resources.filter((r) => !r.sample) }));

  const savePattern = (pattern: SavedPattern) =>
    setData((d) => ({
      ...d,
      patterns: d.patterns.some((p) => p.id === pattern.id)
        ? d.patterns.map((p) => (p.id === pattern.id ? pattern : p))
        : [pattern, ...d.patterns],
    }));

  const deletePattern = (id: string) =>
    setData((d) => ({ ...d, patterns: d.patterns.filter((p) => p.id !== id) }));

  const saveDraft = (featureId: string, payload: unknown) =>
    setData((d) => {
      const previous = d.drafts[featureId];
      if (previous && JSON.stringify(previous.payload) === JSON.stringify(payload)) return d;
      return {
        ...d,
        drafts: {
          ...d.drafts,
          [featureId]: { featureId, payload, updatedAt: new Date().toISOString() },
        },
      };
    });

  const clearDraft = (featureId: string) =>
    setData((d) => {
      if (!d.drafts[featureId]) return d;
      const drafts = { ...d.drafts };
      delete drafts[featureId];
      return { ...d, drafts };
    });

  const saveOutput: Workspace["saveOutput"] = (output) =>
    setData((d) => {
      const now = new Date().toISOString();
      const existing = d.outputs.find((item) => sameWork(item, output));
      return {
        ...d,
        outputs: [
          {
            ...output,
            id: existing?.id ?? crypto.randomUUID(),
            createdAt: existing?.createdAt ?? now,
            updatedAt: now,
            completedAt: output.status === "completed" ? now : null,
          },
          ...d.outputs.filter((item) => !sameWork(item, output)),
        ],
      };
    });

  const updateOutput = (output: GeneratedOutput) =>
    setData((d) => ({
      ...d,
      outputs: d.outputs.some((o) => o.id === output.id)
        ? d.outputs.map((o) =>
            o.id === output.id
              ? {
                  ...output,
                  updatedAt: new Date().toISOString(),
                  completedAt:
                    output.status === "completed"
                      ? (output.completedAt ?? new Date().toISOString())
                      : null,
                }
              : o,
          )
        : [output, ...d.outputs],
    }));

  const deleteOutput = (id: string) =>
    setData((d) => ({ ...d, outputs: d.outputs.filter((o) => o.id !== id) }));

  const restoreWorkspace = (restored: WorkspaceData) =>
    setData(normalizeWorkspace(restored, defaultIds));

  const mergeCloud = (resources: Resource[], outputs: GeneratedOutput[]) =>
    setData((d) => ({
      ...d,
      resources: mergeById(d.resources, resources),
      outputs: mergeById(d.outputs, outputs),
    }));

  const toggleFeature = (id: string) =>
    setData((d) => ({
      ...d,
      enabledFeatureIds: d.enabledFeatureIds.includes(id)
        ? d.enabledFeatureIds.filter((i) => i !== id)
        : [...d.enabledFeatureIds, id],
    }));

  return {
    ...data,
    ready,
    storageError,
    saveResource,
    deleteResource,
    clearSamples,
    savePattern,
    deletePattern,
    saveDraft,
    clearDraft,
    saveOutput,
    updateOutput,
    deleteOutput,
    restoreWorkspace,
    mergeCloud,
    toggleFeature,
  };
}

function mergeById<T extends { id: string; updatedAt: string }>(local: T[], cloud: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of local) map.set(item.id, item);
  for (const item of cloud) {
    const existing = map.get(item.id);
    if (!existing || item.updatedAt > existing.updatedAt) map.set(item.id, item);
  }
  return Array.from(map.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function isWorkspace(value: unknown): value is WorkspaceData {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    !containsRawBinary(value) &&
    Array.isArray(v["resources"]) &&
    v["resources"].every(isResource) &&
    Array.isArray(v["outputs"]) &&
    v["outputs"].every(isOutput) &&
    (v["patterns"] === undefined ||
      (Array.isArray(v["patterns"]) && v["patterns"].every(isPattern))) &&
    (v["drafts"] === undefined || (!!v["drafts"] && typeof v["drafts"] === "object")) &&
    Array.isArray(v["enabledFeatureIds"]) &&
    v["enabledFeatureIds"].every((id) => typeof id === "string")
  );
}

function isResource(r: unknown): r is Resource {
  if (!r || typeof r !== "object") return false;
  const v = r as Record<string, unknown>;
  return (
    typeof v["id"] === "string" &&
    typeof v["title"] === "string" &&
    typeof v["content"] === "string" &&
    typeof v["subject"] === "string" &&
    typeof v["standard"] === "string" &&
    isLanguage(v["language"])
  );
}

function isOutput(o: unknown): o is GeneratedOutput {
  if (!o || typeof o !== "object") return false;
  const v = o as Record<string, unknown>;
  return (
    typeof v["id"] === "string" &&
    typeof v["title"] === "string" &&
    typeof v["content"] === "string" &&
    typeof v["featureId"] === "string" &&
    isLanguage(v["language"])
  );
}

function isPattern(p: unknown): p is SavedPattern {
  if (!p || typeof p !== "object") return false;
  const v = p as Record<string, unknown>;
  return (
    typeof v["id"] === "string" &&
    typeof v["title"] === "string" &&
    typeof v["featureId"] === "string" &&
    typeof v["content"] === "string" &&
    isLanguage(v["language"])
  );
}

function containsRawBinary(value: unknown): boolean {
  if (typeof value === "string") return /^data:(image|application)\//i.test(value);
  if (!value || typeof value !== "object") return false;
  for (const [key, nested] of Object.entries(value)) {
    if (/^(rawFile|binary|base64|blob|dataUrl)$/i.test(key)) return true;
    if (containsRawBinary(nested)) return true;
  }
  return false;
}

function normalizeWorkspace(value: WorkspaceData, defaultIds: string[]): WorkspaceData {
  return {
    resources: value.resources.map((resource) => ({
      id: resource.id,
      title: resource.title,
      subject: resource.subject,
      standard: resource.standard,
      language: resource.language,
      content: resource.content,
      updatedAt: resource.updatedAt || new Date(0).toISOString(),
      ...(resource.sample === true ? { sample: true } : {}),
      ...(typeof resource.storagePath === "string" ? { storagePath: resource.storagePath } : {}),
      ...(typeof resource.externalUrl === "string" && /^https:\/\//i.test(resource.externalUrl)
        ? { externalUrl: resource.externalUrl }
        : {}),
    })),
    outputs: value.outputs.map((output) => {
      const createdAt = output.createdAt || output.updatedAt || new Date(0).toISOString();
      const status = output.status === "completed" ? "completed" : "in_progress";
      return {
        id: output.id,
        title: output.title,
        featureId: output.featureId,
        content: output.content,
        language: output.language,
        status,
        createdAt,
        updatedAt: output.updatedAt || createdAt,
        completedAt: status === "completed" ? (output.completedAt ?? createdAt) : null,
      };
    }),
    patterns: (value.patterns ?? []).map((pattern) => ({
      id: pattern.id,
      title: pattern.title,
      featureId: pattern.featureId,
      language: pattern.language,
      content: pattern.content,
      updatedAt: pattern.updatedAt || new Date(0).toISOString(),
    })),
    drafts: value.drafts ?? {},
    enabledFeatureIds: Array.from(new Set([...defaultIds, ...value.enabledFeatureIds])),
  };
}

export function parseWorkspaceBackup(raw: string, defaultIds: string[]): WorkspaceData {
  if (new TextEncoder().encode(raw).length > MAX_STORAGE_BYTES) {
    throw new Error("This backup is larger than the safe 4.5 MB workspace limit.");
  }
  const value: unknown = JSON.parse(raw);
  if (!isWorkspace(value)) throw new Error("This is not a valid B.Ed. Desk backup.");
  return normalizeWorkspace(value, defaultIds);
}

export function workspaceStorageBytes(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? "";
    return new TextEncoder().encode(raw).length;
  } catch {
    return 0;
  }
}

export function sameWork(a: { title: string; content: string; featureId: string }, b: { title: string; content: string; featureId: string }): boolean {
  return a.featureId === b.featureId && a.title.trim().toLocaleLowerCase() === b.title.trim().toLocaleLowerCase() && a.content.trim() === b.content.trim();
}
export function uniqueHistory(outputs: GeneratedOutput[]): GeneratedOutput[] {
  return [...outputs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).filter((item, index, all) => all.findIndex((other) => sameWork(item, other)) === index);
}
