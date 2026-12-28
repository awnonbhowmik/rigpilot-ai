import { beforeEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ owner: vi.fn(), connection: vi.fn() }));
vi.mock("@/lib/auth/auth.server", () => ({
  authSettings: () => ({}),
  getOwner: mock.owner,
  sameOrigin: (origin: string | null) => origin === "https://rigpilot.example",
}));
vi.mock("@/lib/database/private", () => ({ privateStore: mock.connection }));
vi.mock("@/lib/security/environment", () => ({ serverEnvironment: vi.fn() }));
import { GET, POST } from "@/app/api/private-workspace/route";

beforeEach(() => {
  mock.owner.mockReset();
  mock.connection.mockReset();
});

it("rejects cross-origin writes before opening the private database", async () => {
  mock.owner.mockResolvedValue({ githubId: "9921" });
  const response = await POST(
    new Request("https://rigpilot.example/api/private-workspace", {
      method: "POST",
      headers: {
        origin: "https://other.example",
        "content-type": "application/json",
      },
      body: JSON.stringify({ op: "evaluate-alerts" }),
    }),
  );
  expect(response.status).toBe(403);
  expect(mock.connection).not.toHaveBeenCalled();
});

it("returns a private outage response without leaking connection details", async () => {
  mock.owner.mockResolvedValue({ githubId: "9921" });
  mock.connection.mockReturnValue({
    transaction: () =>
      Promise.reject(new Error("Synthetic PostgreSQL private role failure.")),
  });
  const response = await GET(
    new Request("https://rigpilot.example/api/private-workspace?view=export"),
  );
  expect(response.status).toBe(503);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(await response.text()).not.toContain("Synthetic PostgreSQL");
});
