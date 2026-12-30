import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { parseWorkspaceBackup } from "@/core/useWorkspace";
import type { Json } from "@/integrations/supabase/types";

const workspaceSchema = z.string().max(4_500_000).transform((raw) => parseWorkspaceBackup(raw, []));

export const loadAccountWorkspace = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.from("workspace_snapshots").select("payload,revision").eq("user_id", context.userId).maybeSingle();
    if (error) throw new Error("Your cloud workspace could not be opened.");
    return data ? { workspace: JSON.stringify(parseWorkspaceBackup(JSON.stringify(data.payload), [])), revision: data.revision } : null;
  });

export const saveAccountWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ workspace: workspaceSchema, revision: z.number().int().min(0) }))
  .handler(async ({ data, context }) => {
    const { data: revision, error } = await context.supabase.rpc("save_workspace_snapshot", { p_payload: data.workspace as unknown as Json, p_revision: data.revision });
    if (error) throw new Error("Your cloud workspace could not be saved.");
    if (revision === -1) return { ok: false as const, revision: data.revision };
    return { ok: true as const, revision };
  });