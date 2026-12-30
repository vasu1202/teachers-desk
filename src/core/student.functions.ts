import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { StudentProfile } from "./types/workspace";

interface ProfileRow {
  remaining_uses: unknown;
  plan_type: string;
  plan_expires_at: string | null;
  first_login_at: string;
  mobile?: string | null;
  tool_expiries?: unknown;
}

function mapProfile(row: ProfileRow, isAdmin = false): StudentProfile {
  const toolExpiries: Record<string, string> = {};
  if (row.tool_expiries && typeof row.tool_expiries === "object") {
    for (const [key, value] of Object.entries(row.tool_expiries)) {
      if (typeof value === "string") toolExpiries[key] = value;
    }
  }
  const remainingUses: Record<string, number> = {};
  if (row.remaining_uses && typeof row.remaining_uses === "object") {
    for (const [key, value] of Object.entries(row.remaining_uses)) {
      if (typeof value === "number") remainingUses[key] = value;
    }
  }
  return {
    remainingUses,
    planType: row.plan_type === "monthly_pass" ? "monthly_pass" : "free",
    planExpiresAt: row.plan_expires_at,
    firstLoginAt: row.first_login_at,
    mobile: row.mobile ?? null,
    toolExpiries,
    isAdmin,
  };
}

export const activateStudentSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ deviceId: z.string().min(8).max(100), sessionId: z.string().min(8).max(100) }),
  )
  .handler(async ({ data, context }) => {
    const { data: existing } = await context.supabase
      .from("student_profiles")
      .select("active_device_id")
      .eq("user_id", context.userId)
      .maybeSingle();
    const { data: row, error } = await context.supabase.rpc("activate_student_session", {
      p_device_id: data.deviceId,
      p_session_id: data.sessionId,
    });
    if (error || !row) throw new Error("Your student session could not be activated.");
    let mobile = row.mobile;
    if (!mobile) {
      // The mobile number entered at sign-up travels in the account metadata until the profile exists.
      const { data: user } = await context.supabase.auth.getUser();
      const fromSignup = user.user?.user_metadata?.["mobile"];
      if (typeof fromSignup === "string" && /^\+?[0-9]{10,13}$/.test(fromSignup)) {
        const { error: mobileError } = await context.supabase.rpc("set_my_mobile", { p_mobile: fromSignup });
        if (!mobileError) mobile = fromSignup;
      }
    }
    const { data: adminRole } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    return {
      profile: mapProfile({ ...row, mobile }, Boolean(adminRole)),
      isFirstLogin: !existing,
      replacedDevice: Boolean(existing?.active_device_id && existing.active_device_id !== data.deviceId),
    };
  });

export const validateStudentSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ deviceId: z.string(), sessionId: z.string() }))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("student_profiles")
      .select("active_device_id, active_session_id")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw new Error("Your session could not be checked.");
    return {
      valid: row?.active_device_id === data.deviceId && row?.active_session_id === data.sessionId,
    };
  });

interface ConsumePayload {
  allowed: boolean;
  remainingUses: number;
  planType: string;
  planExpiresAt: string | null;
}

export const consumeStudentToolUse = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ featureId: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("consume_tool_use", {
      p_feature_id: data.featureId,
    });
    if (error || !result) throw new Error("Your free-use balance could not be updated.");
    const payload = result as unknown as ConsumePayload;
    return {
      allowed: Boolean(payload.allowed),
      remainingUses: Number(payload.remainingUses) || 0,
      planType: payload.planType === "monthly_pass" ? ("monthly_pass" as const) : ("free" as const),
      planExpiresAt: payload.planExpiresAt,
    };
  });

export const saveStudentMobile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ mobile: z.string().regex(/^\+?[0-9]{10,13}$/) }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("set_my_mobile", { p_mobile: data.mobile });
    if (error) throw new Error("The mobile number could not be saved.");
    return { mobile: data.mobile };
  });

export interface AdminStats {
  users: number;
  newThisMonth: number;
  withMobile: number;
  activeSubscribers: number;
  earningsPaise: number;
  earningsThisMonthPaise: number;
  paidOrders: number;
}

export const getAdminStats = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminStats> => {
    const { data, error } = await context.supabase.rpc("admin_dashboard_stats");
    if (error || !data) throw new Error("Only the admin account can open the dashboard.");
    const value = data as Record<string, unknown>;
    const n = (key: string) => Number(value[key]) || 0;
    return {
      users: n("users"),
      newThisMonth: n("newThisMonth"),
      withMobile: n("withMobile"),
      activeSubscribers: n("activeSubscribers"),
      earningsPaise: n("earningsPaise"),
      earningsThisMonthPaise: n("earningsThisMonthPaise"),
      paidOrders: n("paidOrders"),
    };
  });
