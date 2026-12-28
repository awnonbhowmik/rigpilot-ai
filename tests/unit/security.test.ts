import { describe, expect, it, vi } from "vitest";
import {
  createRequestBudget,
  QuotaExhaustedError,
} from "@/lib/security/request-budget";
import { validateEnvironment } from "@/lib/validation/environment";

describe("the server environment", () => {
  it("defaults to demo with cloud AI disabled and allows blank placeholder credentials", () => {
    expect(
      validateEnvironment({ DATABASE_URL: "", GEMINI_API_KEY: "" }),
    ).toMatchObject({
      RIGPILOT_MODE: "demo",
      AI_MONTHLY_REQUEST_LIMIT: 100,
      AI_CLOUD_ENABLED: "false",
      GEMINI_FREE_RPM: 0,
      RETAILER_MONTHLY_REQUEST_LIMIT: 200,
      RETAILER_HOURLY_REQUEST_LIMIT: 20,
      RETAILER_LIVE_ENABLED: "false",
      PROVIDER_CACHE_TTL_SECONDS: 0,
      DATABASE_URL: undefined,
      GEMINI_API_KEY: undefined,
    });
  });

  it("rejects live mode and invalid configuration without including values in the error", () => {
    expect(() => validateEnvironment({ RIGPILOT_MODE: "live" })).toThrow(
      "RIGPILOT_MODE",
    );
    expect(() =>
      validateEnvironment({
        DATABASE_URL: "https://secret-placeholder.invalid",
      }),
    ).toThrow(/^Invalid server environment settings: DATABASE_URL$/);
    expect(() =>
      validateEnvironment({ AI_MONTHLY_REQUEST_LIMIT: "1.5" }),
    ).toThrow("AI_MONTHLY_REQUEST_LIMIT");
  });
});

describe("request budgets", () => {
  it("deduplicates concurrent requests and caches successful responses until expiry", async () => {
    let time = Date.UTC(2026, 11, 1);
    const budget = createRequestBudget<string>(
      { monthlyLimit: 2, cacheTtlMs: 1000 },
      () => time,
    );
    const load = vi.fn(async () => "fixture");
    expect(
      await Promise.all([budget.run("same", load), budget.run("same", load)]),
    ).toEqual(["fixture", "fixture"]);
    expect(await budget.run("same", load)).toBe("fixture");
    expect(load).toHaveBeenCalledTimes(1);
    time += 1100;
    await budget.run("same", load);
    expect(load).toHaveBeenCalledTimes(2);
    await expect(budget.run("different", load)).rejects.toBeInstanceOf(
      QuotaExhaustedError,
    );
  });

  it("counts failure toward the request limit and resets at a UTC month boundary", async () => {
    let time = Date.UTC(2026, 11, 31);
    const budget = createRequestBudget<string>(
      { monthlyLimit: 1, cacheTtlMs: 0 },
      () => time,
    );
    const failed = vi.fn(async () => {
      throw new Error("provider error");
    });
    const load = vi.fn(async () => "fixture");
    await expect(budget.run("same", failed)).rejects.toThrow("provider error");
    await expect(budget.run("same", load)).rejects.toBeInstanceOf(
      QuotaExhaustedError,
    );
    time = Date.UTC(2027, 0, 1);
    await expect(budget.run("same", load)).resolves.toBe("fixture");
  });

  it("treats a zero limit as disabled", async () => {
    const budget = createRequestBudget({ monthlyLimit: 0, cacheTtlMs: 0 });
    const load = vi.fn();
    await expect(budget.run("any", load)).rejects.toBeInstanceOf(
      QuotaExhaustedError,
    );
    expect(load).not.toHaveBeenCalled();
  });
});
