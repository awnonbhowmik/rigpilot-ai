import { sql } from "drizzle-orm";
import { authSettings, getOwner, sameOrigin } from "@/lib/auth/auth.server";
import { privateStore } from "@/lib/database/private";
import { serverEnvironment } from "@/lib/security/environment";
import { readLimitedJson } from "@/lib/security/json";
import { createQuota } from "@/lib/retailers/quota";
import { compatibilityEngine } from "@/features/compatibility/model/engine";
import { mutation, recordId } from "@/features/owner/model/model";
import {
  buildHistory,
  exportArchive,
  TrackingError,
  trackingMutation,
  workspace,
} from "@/lib/database/tracking/store";
import { optimizerParts } from "@/features/catalog/model/optimizer-pool";
import { curatedParts } from "@/features/catalog/model/curated";
import manifest from "../../../../data/catalog/manifest.json";
import { readDatabaseReadiness } from "@/lib/database/readiness";
import { roleCapabilities } from "@/lib/database/role-policy";
import { operationalFailure } from "@/lib/security/operational-log";
import { readPerformance } from "@/features/performance/model/private-store";
import { privateArchive } from "@/features/owner/model/model";

export const runtime = "nodejs";
const headers = {
  "Cache-Control": "private, no-store",
  Vary: "Cookie",
  "X-Content-Type-Options": "nosniff",
};
const json = (body: unknown, status = 200) =>
  Response.json(body, { headers, status });
const requestLimit = 2 * 1024 * 1024;

async function handle(request: Request) {
  try {
    const owner = await getOwner(request.headers);
    if (!owner || !authSettings())
      return json({ error: "Sign in as the configured owner." }, 401);
    if (
      request.headers.get("sec-fetch-site") === "cross-site" ||
      (request.method === "POST" && !sameOrigin(request.headers.get("origin")))
    )
      return json({ error: "This request must come from the workspace." }, 403);
    const db = privateStore();
    if (request.method === "GET") {
      const url = new URL(request.url);
      switch (url.searchParams.get("view")) {
        case "diagnostics": {
          const env = serverEnvironment();
          const info = await readDatabaseReadiness(db, owner.githubId);
          const grants = info.schema
            ? await roleCapabilities(db, "runtime")
            : null;
          const quota = info.quota.available
            ? await createQuota(
                db,
                {
                  hourly: env.RETAILER_HOURLY_REQUEST_LIMIT,
                  monthly: env.RETAILER_MONTHLY_REQUEST_LIMIT,
                },
                env.RETAILER_RESULT_RETENTION === "normalized",
              )
                .settings()
                .catch(() => null)
            : null;
          return json({
            ...info,
            authentication: true,
            database: true,
            catalogBackend: env.CATALOG_BACKEND,
            curatedParts: curatedParts.length,
            evidenceVersion: compatibilityEngine.evidenceVersion,
            retailerConfigured:
              env.RETAILER_LIVE_ENABLED === "true" &&
              Boolean(env.SERPAPI_API_KEY),
            runtimeGrants:
              grants &&
              !grants.can_create &&
              grants.schema_usage &&
              grants.sequence_usage &&
              grants.column_update &&
              !grants.missing.length,
            hourly: quota
              ? { ...quota.hourly, limit: env.RETAILER_HOURLY_REQUEST_LIMIT }
              : null,
            monthly: quota
              ? { ...quota.monthly, limit: env.RETAILER_MONTHLY_REQUEST_LIMIT }
              : null,
          });
        }
        case "ready": {
          const env = serverEnvironment();
          const readiness = await db.query<{
            migrated: boolean;
            imported: number;
          }>(sql`SELECT
            to_regclass('public.owner_inventory') IS NOT NULL AS migrated,
            (SELECT count(*)::integer FROM catalog_components WHERE provider = ${manifest.provider} AND revision = ${manifest.revision}) AS imported`);
          const config = {
            hourly: env.RETAILER_HOURLY_REQUEST_LIMIT,
            monthly: env.RETAILER_MONTHLY_REQUEST_LIMIT,
          };
          const retailer =
            env.RETAILER_LIVE_ENABLED === "true" &&
            Boolean(env.SERPAPI_API_KEY);
          const quota = await createQuota(
            db,
            config,
            env.RETAILER_RESULT_RETENTION === "normalized",
          )
            .settings()
            .catch(() => undefined);
          return json({
            authentication: true,
            database: true,
            migrated: readiness[0]?.migrated ?? false,
            catalog: env.CATALOG_BACKEND,
            catalogCount:
              env.CATALOG_BACKEND === "sample"
                ? curatedParts.length
                : env.CATALOG_BACKEND === "postgres"
                  ? (readiness[0]?.imported ?? 0)
                  : null,
            canonicalImported: readiness[0]?.imported ?? 0,
            candidates: optimizerParts.length,
            evidenceVersion: compatibilityEngine.evidenceVersion,
            retailerConfigured: retailer,
            retailerEnabled: quota?.enabled ?? false,
            hourly: quota?.hourly.remaining ?? null,
            monthly: quota?.monthly.remaining ?? null,
            retention: env.RETAILER_RESULT_RETENTION,
          });
        }
        case "history": {
          const id = recordId.safeParse(url.searchParams.get("id"));
          return id.success
            ? json(await buildHistory(db, owner.githubId, id.data))
            : json({ error: "Choose a valid build." }, 400);
        }
        case "export":
          return json(
            await db.transaction(async (connection) => {
              await connection.query(
                sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY`,
              );
              const [tracking, performance] = await Promise.all([
                exportArchive(connection, owner.githubId),
                readPerformance(connection, owner.githubId),
              ]);
              return privateArchive.parse({
                ...tracking,
                version: 2,
                performance,
              });
            }),
          );
        case null:
          return json(
            await db.transaction(async (connection) => {
              await connection.query(
                sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY`,
              );
              return workspace(connection, owner.githubId);
            }),
          );
        default:
          return json({ error: "Unknown workspace view." }, 404);
      }
    }
    if (
      request.headers.get("content-type")?.split(";")[0] !== "application/json"
    )
      return json({ error: "Use a JSON request." }, 415);
    const body = await readLimitedJson(request, requestLimit).catch(
      () => undefined,
    );
    const parsed = mutation.safeParse(body);
    if (!parsed.success)
      return json(
        {
          error: "Review the highlighted values or the import format and size.",
          fields: parsed.error.issues
            .slice(0, 4)
            .map((issue) => issue.path.join(".")),
        },
        400,
      );
    if (
      parsed.data.op !== "import" &&
      parsed.data.op !== "preview-import" &&
      JSON.stringify(body).length > 200_000
    )
      return json(
        { error: "This workspace operation exceeds its size limit." },
        413,
      );
    return json(await trackingMutation(db, owner.githubId, parsed.data));
  } catch (error) {
    if (error instanceof TrackingError)
      return json({ error: error.message }, error.status);
    const requestId = operationalFailure("private-workspace", "database");
    return json(
      {
        error:
          "The private workspace database or migration is unavailable. Try again when it is ready.",
        requestId,
      },
      503,
    );
  }
}
export const GET = handle;
export const POST = handle;
