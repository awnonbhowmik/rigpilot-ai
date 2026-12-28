import { expect, it, vi } from "vitest";

const stubs = vi.hoisted(() => ({
  getOwner: vi.fn(),
  privateStore: vi.fn(),
  authSettings: vi.fn(() => ({
    origin: "https://rigpilot.example",
    secret: "test-only",
  })),
  sameOrigin: (origin: string | null) => origin === "https://rigpilot.example",
}));
vi.mock("@/lib/auth/auth.server", () => stubs);
vi.mock("@/lib/database/private", () => ({ privateStore: stubs.privateStore }));
vi.mock("@/lib/security/environment", () => ({
  serverEnvironment: () => ({
    RETAILER_LIVE_ENABLED: "false",
    RETAILER_RESULT_RETENTION: "none",
    RETAILER_HOURLY_REQUEST_LIMIT: 20,
    RETAILER_MONTHLY_REQUEST_LIMIT: 200,
  }),
}));

import { GET, POST } from "@/app/api/owner/[operation]/route";

it("rejects anonymous reads and authenticated cross-origin or oversized writes before provider work", async () => {
  const path = "https://rigpilot.example/api/owner/search";
  const route = { params: Promise.resolve({ operation: "search" }) };
  stubs.getOwner.mockResolvedValue(null);
  expect((await GET(new Request(path), route)).status).toBe(401);
  stubs.getOwner.mockResolvedValue({ githubId: "12345" });
  const cross = await POST(
    new Request(path, {
      method: "POST",
      headers: {
        Origin: "https://other.example",
        "Content-Type": "application/json",
      },
      body: "{}",
    }),
    route,
  );
  expect(cross.status).toBe(403);
  expect(stubs.privateStore).not.toHaveBeenCalled();
  const oversized = await POST(
    new Request(path, {
      method: "POST",
      headers: {
        Origin: "https://rigpilot.example",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ text: "x".repeat(17000) }),
    }),
    route,
  );
  expect(oversized.status).toBe(400);
  expect(oversized.headers.get("cache-control")).toContain("no-store");
});
