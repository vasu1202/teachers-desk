import { describe, expect, it, vi } from "vitest";
import { activateWithSession } from "./sessionActivation";
describe("fresh-browser session activation", () => {
  it("reads the session before activating and retries a missing bearer once", async () => {
    const read = vi.fn().mockResolvedValue(true);
    const activate = vi.fn().mockRejectedValueOnce(new Error("Unauthorized: No token")).mockResolvedValue("account");
    expect(await activateWithSession(read, activate)).toBe("account");
    expect(read).toHaveBeenCalledTimes(2);
    expect(activate).toHaveBeenCalledTimes(2);
    expect(read.mock.invocationCallOrder[0]).toBeLessThan(activate.mock.invocationCallOrder[0]!);
  });
  it("never activates without a session or retries a non-auth failure", async () => {
    const activate = vi.fn().mockRejectedValue(new Error("Connection failed"));
    await expect(activateWithSession(async () => false, activate)).rejects.toThrow("log in again");
    expect(activate).not.toHaveBeenCalled();
    await expect(activateWithSession(async () => true, activate)).rejects.toThrow("Connection failed");
    expect(activate).toHaveBeenCalledTimes(1);
  });
});
