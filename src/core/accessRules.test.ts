import { describe, expect, it } from "vitest";
import { FREE_USES_PER_TOOL, hasActiveMonthlyPass, hasActiveToolSubscription, TOOL_SUBSCRIPTION_DAYS } from "./accessRules";
import type { StudentProfile } from "./types/workspace";

describe("Student access rules", () => {
  it("gives each new student exactly two free uses per tool", () => {
    expect(FREE_USES_PER_TOOL).toBe(2);
  });
  it("recognizes an existing paid pass only before its expiry instant", () => {
    const profile: StudentProfile = {
      remainingUses: { "lesson-plan": 0 },
      planType: "monthly_pass",
      planExpiresAt: "2026-12-31T00:00:00.000Z",
      firstLoginAt: "2026-12-01T00:00:00.000Z",
      mobile: null,
      toolExpiries: {},
      isAdmin: false,
    };
    expect(hasActiveMonthlyPass(profile, Date.parse("2026-12-30T23:59:59.999Z"))).toBe(true);
    expect(hasActiveMonthlyPass(profile, Date.parse("2026-12-31T00:00:00.000Z"))).toBe(false);
    expect(hasActiveMonthlyPass({ ...profile, planType: "free" }, Date.parse("2026-12-30T00:00:00.000Z"))).toBe(false);
  });
  it("keeps each paid tool subscribed for its own 20 days only", () => {
    expect(TOOL_SUBSCRIPTION_DAYS).toBe(20);
    const profile: StudentProfile = {
      remainingUses: {},
      planType: "free",
      planExpiresAt: null,
      firstLoginAt: "2026-12-01T00:00:00.000Z",
      mobile: "9876543210",
      toolExpiries: { "lesson-plan": "2026-12-21T00:00:00.000Z" },
      isAdmin: false,
    };
    const before = Date.parse("2026-12-20T23:59:59.000Z");
    expect(hasActiveToolSubscription(profile, "lesson-plan", before)).toBe(true);
    expect(hasActiveToolSubscription(profile, "wpm-dictation", before)).toBe(false);
    expect(hasActiveToolSubscription(profile, "lesson-plan", Date.parse("2026-12-21T00:00:00.000Z"))).toBe(false);
  });
  it("gives an admin every tool without a subscription", () => {
    const admin: StudentProfile = {
      remainingUses: {},
      planType: "free",
      planExpiresAt: null,
      firstLoginAt: "2026-12-01T00:00:00.000Z",
      mobile: null,
      toolExpiries: {},
      isAdmin: true,
    };
    expect(hasActiveToolSubscription(admin, "presentation-studio")).toBe(true);
    expect(hasActiveToolSubscription({ ...admin, isAdmin: false }, "presentation-studio")).toBe(false);
  });
});
