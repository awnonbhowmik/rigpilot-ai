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
import {
  GET as GET_PERFORMANCE,
  POST as POST_PERFORMANCE,
} from "@/app/api/performance-owner/route";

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

it("protects performance records during authorization, validation, and database outages", async () => {
  const url = "https://rigpilot.example/api/performance-owner";
  expect((await GET_PERFORMANCE(new Request(url))).status).toBe(401);
  mock.owner.mockResolvedValue({ githubId: "9921" });
  const post = (origin: string, body: string) =>
    POST_PERFORMANCE(
      new Request(url, {
        method: "POST",
        headers: { "content-type": "application/json", origin },
        body,
      }),
    );
  expect((await post("https://other.example", "{}")).status).toBe(403);
  expect((await post("https://rigpilot.example", "{")).status).toBe(400);
  expect(
    (
      await post(
        "https://rigpilot.example",
        JSON.stringify({ padding: "a".repeat(100_000) }),
      )
    ).status,
  ).toBe(400);
  expect(mock.connection).not.toHaveBeenCalled();
  mock.connection.mockReturnValue({
    query: async () => {
      throw new Error("Synthetic database address");
    },
  });
  const outage = await GET_PERFORMANCE(new Request(url));
  expect(outage.status).toBe(503);
  expect(outage.headers.get("cache-control")).toBe("private, no-store");
  expect(await outage.text()).not.toContain("Synthetic database address");
});
