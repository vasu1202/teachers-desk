import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { GeneratedOutput, Resource } from "./types/workspace";
import { isLanguage } from "./languages";

const resourceSchema = z.object({
  id: z.string().min(1).max(100),
  title: z.string().min(1).max(300),
  subject: z.string().min(1).max(120),
  standard: z.string().min(1).max(120),
  language: z.enum(["en", "ml", "ta", "te", "hi", "kn"]),
  content: z.string().min(1).max(300_000),
  updatedAt: z.string().max(50),
  storagePath: z.string().max(500).optional(),
  externalUrl: z.string().url().startsWith("https://").max(2000).optional(),
});

const outputSchema = z.object({
  id: z.string().min(1).max(100),
  title: z.string().min(1).max(300),
  featureId: z.string().min(1).max(100),
  language: z.enum(["en", "ml", "ta", "te", "hi", "kn"]),
  content: z.string().min(1).max(500_000),
  status: z.enum(["in_progress", "completed"]),
  createdAt: z.string().max(50),
  updatedAt: z.string().max(50),
  completedAt: z.string().max(50).nullable(),
});

const syncSchema = z.object({
  resources: z.array(resourceSchema).max(300),
  outputs: z.array(outputSchema).max(500),
});

export const syncLocalWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(syncSchema)
  .handler(async ({ data, context }) => {
    if (data.resources.length) {
      const rows = data.resources.map((resource) => ({
        user_id: context.userId,
        id: resource.id,
        title: resource.title,
        subject: resource.subject,
        standard: resource.standard,
        language: resource.language,
        content: resource.content,
        storage_path: resource.storagePath ?? null,
        external_url: resource.externalUrl ?? null,
        updated_at: resource.updatedAt,
      }));
      const { error } = await context.supabase
        .from("resources")
        .upsert(rows, { onConflict: "user_id,id" });
      if (error) throw new Error("Your resources could not be synced.");
    }
    if (data.outputs.length) {
      const rows = data.outputs.map((output) => ({
        user_id: context.userId,
        id: output.id,
        title: output.title,
        feature_id: output.featureId,
        language: output.language,
        content: output.content,
        status: output.status,
        created_at: output.createdAt,
        updated_at: output.updatedAt,
        completed_at: output.completedAt,
      }));
      const { error } = await context.supabase
        .from("saved_work_history")
        .upsert(rows, { onConflict: "user_id,id" });
      if (error) throw new Error("Your saved work could not be synced.");
    }
    return { resources: data.resources.length, outputs: data.outputs.length };
  });

export const downloadCloudWorkspace = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [resourcesResult, outputsResult] = await Promise.all([
      context.supabase
        .from("resources")
        .select("id,title,subject,standard,language,content,storage_path,external_url,updated_at")
        .order("updated_at", { ascending: false })
        .limit(300),
      context.supabase
        .from("saved_work_history")
        .select("id,title,feature_id,language,content,status,created_at,updated_at,completed_at")
        .order("updated_at", { ascending: false })
        .limit(500),
    ]);
    if (resourcesResult.error || outputsResult.error) {
      throw new Error("Your cloud workspace could not be opened.");
    }
    const resources: Resource[] = resourcesResult.data.map((row) => ({
      id: row.id,
      title: row.title,
      subject: row.subject,
      standard: row.standard,
      language: isLanguage(row.language) ? row.language : "en",
      content: row.content,
      updatedAt: row.updated_at,
      ...(row.storage_path ? { storagePath: row.storage_path } : {}),
      ...(row.external_url ? { externalUrl: row.external_url } : {}),
    }));
    const outputs: GeneratedOutput[] = outputsResult.data.map((row) => ({
      id: row.id,
      title: row.title,
      featureId: row.feature_id,
      language: isLanguage(row.language) ? row.language : "en",
      content: row.content,
      status: row.status === "completed" ? "completed" : "in_progress",
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      completedAt: row.completed_at,
    }));
    return { resources, outputs };
  });
