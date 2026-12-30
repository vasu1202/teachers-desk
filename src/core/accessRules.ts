import type { StudentProfile } from "./types/workspace";

export const FREE_USES_PER_TOOL = 2;

export function hasActiveMonthlyPass(profile: StudentProfile | null, now = Date.now()): boolean {
  return (
    profile?.planType === "monthly_pass" &&
    typeof profile.planExpiresAt === "string" &&
    Number.isFinite(Date.parse(profile.planExpiresAt)) &&
    Date.parse(profile.planExpiresAt) > now
  );
}

export const TOOL_SUBSCRIPTION_DAYS = 20;

/** A paid tool is subscribed while its own server-written 20-day end date is in the future; admins have every tool. */
export function hasActiveToolSubscription(
  profile: StudentProfile | null,
  featureId: string,
  now = Date.now(),
): boolean {
  if (profile?.isAdmin) return true;
  if (hasActiveMonthlyPass(profile, now)) return true;
  const expiry = profile?.toolExpiries[featureId];
  return typeof expiry === "string" && Number.isFinite(Date.parse(expiry)) && Date.parse(expiry) > now;
}

/** The soonest tool end date that falls within the reminder window, for expiry reminders. */
export function soonestToolExpiry(
  profile: StudentProfile | null,
  now = Date.now(),
  windowDays = 3,
): { featureId: string; expiresAt: string } | null {
  let best: { featureId: string; expiresAt: string } | null = null;
  for (const [featureId, expiresAt] of Object.entries(profile?.toolExpiries ?? {})) {
    const at = Date.parse(expiresAt);
    if (!Number.isFinite(at) || at <= now || at - now > windowDays * 86_400_000) continue;
    if (!best || at < Date.parse(best.expiresAt)) best = { featureId, expiresAt };
  }
  return best;
}
