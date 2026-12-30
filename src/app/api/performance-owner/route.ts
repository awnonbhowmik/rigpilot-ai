import { getOwner, sameOrigin } from "@/lib/auth/auth.server";
import { privateStore } from "@/lib/database/private";
import { readLimitedJson } from "@/lib/security/json";
import { TrackingError } from "@/lib/database/tracking/store";
import { systemMutation } from "@/features/performance/model/private-model";
import { operationalFailure } from "@/lib/security/operational-log";
import {
  readPerformance,
  savePerformance,
} from "@/features/performance/model/private-store";

export const runtime = "nodejs";
const answer = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      Vary: "Cookie",
      "X-Content-Type-Options": "nosniff",
    },
  });

async function request(input: Request) {
  try {
    const owner = await getOwner(input.headers);
    if (!owner)
      return answer({ error: "Sign in as the configured owner." }, 401);
    if (
      input.headers.get("sec-fetch-site") === "cross-site" ||
      (input.method === "POST" && !sameOrigin(input.headers.get("origin")))
    )
      return answer({ error: "Use the owner workspace origin." }, 403);
    if (input.method === "GET")
      return answer(await readPerformance(privateStore(), owner.githubId));
    if (input.headers.get("content-type")?.split(";")[0] !== "application/json")
      return answer({ error: "Use a JSON request." }, 415);
    const data = systemMutation.safeParse(
      await readLimitedJson(input, 96 * 1024).catch(() => undefined),
    );
    if (!data.success)
      return answer(
        { error: data.error.issues[0]?.message ?? "Review the record." },
        400,
      );
    return answer(
      await savePerformance(privateStore(), owner.githubId, data.data),
    );
  } catch (error) {
    if (error instanceof TrackingError)
      return answer({ error: error.message }, error.status);
    return answer(
      {
        error: "The private performance workspace is temporarily unavailable.",
        requestId: operationalFailure("performance-workspace", "database"),
      },
      503,
    );
  }
}
export const GET = request;
export const POST = request;
