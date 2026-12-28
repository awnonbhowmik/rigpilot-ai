import { readLimitedJson } from "@/lib/security/json";
import { z } from "zod";
import { ownerAuth, sameOrigin } from "@/lib/auth/auth.server";

const noStore = { "Cache-Control": "private, no-store" };

async function handle(request: Request) {
  const auth = ownerAuth();
  const path = new URL(request.url).pathname;
  const allowed =
    request.method === "GET"
      ? path === "/api/auth/callback/github"
      : ["/api/auth/sign-in/social", "/api/auth/sign-out"].includes(path);
  if (!auth || !allowed)
    return new Response(null, { status: 404, headers: noStore });
  if (request.method === "POST" && !sameOrigin(request.headers.get("origin"))) {
    return new Response(null, { status: 403, headers: noStore });
  }
  try {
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
    return new Response(response.body, { status: response.status, headers });
  } catch {
    return new Response(null, { status: 503, headers: noStore });
  }
}

export const GET = handle;
export const POST = handle;
