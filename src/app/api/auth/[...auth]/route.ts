import { readLimitedJson } from "@/lib/security/json";
import { z } from "zod";
import { ownerAuth, sameOrigin } from "@/lib/auth/auth.server";
import { operationalFailure } from "@/lib/security/operational-log";

const noStore = { "Cache-Control": "private, no-store" };

async function handle(request: Request) {
  const path = new URL(request.url).pathname;
  const allowed =
    request.method === "GET"
      ? path === "/api/auth/callback/github"
      : ["/api/auth/sign-in/social", "/api/auth/sign-out"].includes(path);
  if (!allowed) return new Response(null, { status: 404, headers: noStore });
  try {
    const auth = ownerAuth();
    if (!auth) return new Response(null, { status: 404, headers: noStore });
    if (
      request.method === "POST" &&
      !sameOrigin(request.headers.get("origin"))
    ) {
      return new Response(null, { status: 403, headers: noStore });
    }
    let input = request;
    if (request.method === "POST") {
      const body = await readLimitedJson(request, 4096).catch(() => undefined);
      const schema = path.endsWith("sign-out")
        ? z.object({}).strict()
        : z
            .object({
              provider: z.literal("github"),
              callbackURL: z.literal("/settings"),
            })
            .strict();
      const parsed = schema.safeParse(body);
      if (
        !parsed.success ||
        request.headers.get("content-type")?.split(";")[0] !==
          "application/json"
      ) {
        return new Response(null, { status: 400, headers: noStore });
      }
      const headers = new Headers(request.headers);
      headers.delete("content-length");
      input = new Request(request.url, {
        method: "POST",
        headers,
        body: JSON.stringify(parsed.data),
      });
    }
    const response = await auth.handler(input);
    const headers = new Headers(response.headers);
    headers.set("Cache-Control", "private, no-store");
    headers.set("Vary", "Cookie");
    const location = headers.get("location");
    if (
      path === "/api/auth/callback/github" &&
      location?.includes("/settings?signin=failed")
    )
      headers.set(
        "X-RigPilot-Request-Id",
        operationalFailure("auth", "callback-rejected"),
      );
    return new Response(response.body, { status: response.status, headers });
  } catch {
    return new Response(null, {
      status: 503,
      headers: {
        ...noStore,
        "X-RigPilot-Request-Id": operationalFailure("auth", "unavailable"),
      },
    });
  }
}

export const GET = handle;
export const POST = handle;
