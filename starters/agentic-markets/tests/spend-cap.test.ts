import { describe, expect, it } from "vitest";
import { SpendCap, SpendCapRefusalError } from "../src/spend-cap.js";

describe("SpendCap", () => {
  it("allows calls within per-call and session caps", () => {
    const cap = new SpendCap(0.02, 0.25);
    expect(cap.checkBeforeSign(0.01, "token-verdict")).toBeNull();
    cap.recordSpend(0.01);
    expect(cap.sessionSpentUsdc).toBe(0.01);
    expect(cap.checkBeforeSign(0.01, "gas")).toBeNull();
  });

  it("refuses a single call above per-call max", () => {
    const cap = new SpendCap(0.02, 0.25);
    const msg = cap.checkBeforeSign(0.03, "batch-verdict");
    expect(msg).toMatch(/per-call cap/i);
    expect(() => cap.assertBeforeSign(0.03, "batch-verdict")).toThrow(
      SpendCapRefusalError,
    );
  });

  it("refuses when session total would exceed cap", () => {
    const cap = new SpendCap(0.02, 0.25);
    cap.recordSpend(0.24);
    const msg = cap.checkBeforeSign(0.02, "token-verdict");
    expect(msg).toMatch(/session would reach/i);
  });

  it("rejects invalid constructor limits", () => {
    expect(() => new SpendCap(0.3, 0.25)).toThrow(/Per-call cap/);
  });
});