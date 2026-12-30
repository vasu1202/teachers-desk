import { expect, it } from "vitest";
import { expiryApproaching, reminderPayload, type Cart } from "./CommerceProvider";
const cart: Cart = {
  tools: [
    "wpm-dictation",
    "blueprint-builder",
    "lesson-plan",
    "presentation-studio",
    "reflective-diary",
  ],
  storage: true,
  mobile: "9876543210",
  reminderEnabled: true,
  expiresAt: "2026-12-10",
};
it("shows an approaching expiry within seven days when enabled", () => {
  expect(expiryApproaching(cart, Date.parse("2026-12-06"))).toBe(true);
  expect(expiryApproaching(cart, Date.parse("2026-12-01"))).toBe(false);
  expect(expiryApproaching({ ...cart, reminderEnabled: false }, Date.parse("2026-12-06"))).toBe(
    false,
  );
});
it("prepares a reminder payload without activating payment access", () => {
  expect(reminderPayload(cart)).toEqual({
    mobile: "9876543210",
    expiresAt: "2026-12-10",
    channel: "sms",
    consent: true,
    tools: cart.tools,
    monthlyAmount: 298,
  });
});
