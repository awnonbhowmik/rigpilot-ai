import { describe, expect, it } from "vitest";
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
