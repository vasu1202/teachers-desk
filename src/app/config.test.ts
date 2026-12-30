import { describe, expect, it } from "vitest";
import {
  APP_FLAGS,
  FREE_FEATURE_IDS,
  MONTHLY_PRICES,
  monthlyTotal,
  toolOrderTotal,
  vaultSlots,
  canSaveResource,
  MAX_RUNNING_JOBS,
} from "./config";
import { consumeLocalCounter } from "@/core/useLocalAccess";
const paid = [
  "wpm-dictation",
  "blueprint-builder",
  "lesson-plan",
  "presentation-studio",
  "reflective-diary",
];
describe("Verification and pricing guardrails", () => {
  it("requires an account to open the workspace", () => {
    expect(APP_FLAGS.requireLogin).toBe(true);
  });
  it("keeps the keyless payment handoff disabled", () => {
    expect(APP_FLAGS.enablePaymentLink).toBe(false);
  });
  it("prices all paid tools at exactly ₹249 per month", () => {
    expect(paid.reduce((sum, id) => sum + (MONTHLY_PRICES[id] ?? 0), 0)).toBe(249);
    expect(monthlyTotal(paid, false)).toBe(249);
  });
  it("caps paid-tools charges at ₹249", () => {
    expect(monthlyTotal(paid, false, Object.fromEntries(paid.map((id) => [id, 100])))).toBe(249);
  });
  it("adds separate ₹49 storage, totaling ₹298", () => {
    expect(MONTHLY_PRICES["storage"]).toBe(49);
    expect(monthlyTotal(paid, true)).toBe(298);
  });
  it("charges each tool its own price for a 20-day purchase", () => {
    expect(toolOrderTotal(["reflective-diary"])).toEqual({ ids: ["reflective-diary"], rupees: 33 });
    expect(toolOrderTotal(["lesson-plan", "blueprint-builder"]).rupees).toBe(108);
  });
  it("caps a purchase of every paid tool at ₹249 and never charges free, storage or unknown ids", () => {
    expect(toolOrderTotal([...paid, ...paid]).rupees).toBe(249);
    expect(toolOrderTotal(["tet-papers", "storage", "made-up"])).toEqual({ ids: [], rupees: 0 });
  });
  it("charges zero for Dictionary and TET papers", () => {
    expect(monthlyTotal(["companion-dictionary", "tet-papers"], false)).toBe(0);
  });
  it.each(["companion-dictionary", "tet-papers"])("never usage-locks %s", (id) => {
    expect(FREE_FEATURE_IDS.has(id)).toBe(true);
    expect(consumeLocalCounter({ [id]: 0 }, id).result.ok).toBe(true);
  });
  it("preserves unrelated counters and grants exactly 2 paid trials", () => {
    const first = consumeLocalCounter({ "lesson-plan": 0 }, "blueprint-builder");
    expect(first.counters["lesson-plan"]).toBe(0);
    expect(first.counters["blueprint-builder"]).toBe(1);
    const second = consumeLocalCounter(first.counters, "blueprint-builder");
    expect(second.counters["blueprint-builder"]).toBe(0);
    expect(consumeLocalCounter(second.counters, "blueprint-builder").result.ok).toBe(false);
  });
  it("allows no more than 10 new vault files", () => {
    const resources = Array.from({ length: 10 }, (_, index) => ({ id: String(index) }));
    expect(vaultSlots(resources)).toBe(10);
    expect(canSaveResource(resources, { id: "eleven" })).toBe(false);
    expect(canSaveResource(resources, { id: "0" })).toBe(true);
  });
  it("external links use zero file slots", () => {
    const resources = Array.from({ length: 10 }, (_, index) => ({ id: String(index) }));
    expect(vaultSlots([{ externalUrl: "https://example.org" }])).toBe(0);
    expect(canSaveResource(resources, { id: "link", externalUrl: "https://example.org" })).toBe(
      true,
    );
  });
  it("caps running jobs at exactly 2", () => {
    expect(MAX_RUNNING_JOBS).toBe(2);
  });
});
