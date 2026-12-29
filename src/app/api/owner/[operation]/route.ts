import { hintsFromParams } from "@/features/catalog/model/candidate-selection";
import type { z } from "zod";
import { authSettings, getOwner, sameOrigin } from "@/lib/auth/auth.server";
import { createPostgresCatalog } from "@/features/catalog/model/sql-reader";
import { privateStore } from "@/lib/database/private";
import { RetailerError, retailerErrors } from "@/lib/retailers/errors";
import { createQuota } from "@/lib/retailers/quota";
import { searchRetailers } from "@/lib/retailers/search";
import {
  clearProviderSelections,
  listSelections,
  manualOffer,
  removeSelection,
  saveSelection,
} from "@/lib/retailers/selections";
import { createSerpApiProvider } from "@/lib/retailers/serpapi";
import { readOfferTicket } from "@/lib/retailers/ticket";
import { serverEnvironment } from "@/lib/security/environment";
import { readLimitedJson } from "@/lib/security/json";
import { operationalFailure } from "@/lib/security/operational-log";
import { catalogSearchSchema } from "@/schemas/catalog";
import {
  candidateHints,
  importedCandidates,
} from "@/features/catalog/model/candidates.server";
import {
  localOfferSchema,
  lookupSchema,
  offerSelectionSchema,
  ownerSettingsSchema,
  removeOfferSchema,
} from "@/schemas/retailer";

const jsonOptions = { "Cache-Control": "private, no-store", Vary: "Cookie" };
type Route = { params: Promise<{ operation: string }> };

function parse<T>(schema: z.ZodType<T>, value: unknown) {
  const result = schema.safeParse(value);
  if (!result.success) throw new RetailerError("invalid");
  return result.data;
}

async function handle(request: Request, route: Route) {
  try {
    const settings = authSettings();
    const owner = await getOwner(request.headers);
    if (!owner || !settings) throw new RetailerError("unauthorized");
    if (
      request.headers.get("sec-fetch-site") === "cross-site" ||
      (request.method === "POST" && !sameOrigin(request.headers.get("origin")))
    )
      throw new RetailerError("forbidden");
    const { operation } = await route.params;
    if (request.method === "GET" && operation === "session")
      return Response.json({ authenticated: true }, { headers: jsonOptions });
    const db = privateStore();
    const env = serverEnvironment();
    const retain = env.RETAILER_RESULT_RETENTION === "normalized";
    const configured =
      env.RETAILER_LIVE_ENABLED === "true" && Boolean(env.SERPAPI_API_KEY);
    const quota = createQuota(
      db,
      {
        hourly: env.RETAILER_HOURLY_REQUEST_LIMIT,
        monthly: env.RETAILER_MONTHLY_REQUEST_LIMIT,
      },
      retain,
    );
    const answer = (payload: unknown) =>
      Response.json(payload, { headers: jsonOptions });
    if (request.method === "GET") {
      if (operation === "optimizer-catalog") {
        const query = new URL(request.url).searchParams;
        if (query.size > 12) throw new RetailerError("invalid");
        const hints = parse(candidateHints, hintsFromParams(query));
        return answer({ items: await importedCandidates(db, hints) });
      }
      if (operation === "settings")
        return answer({
          ...(await quota.settings()),
          configured,
          retentionAllowed: retain,
        });
      if (operation === "offers")
        return answer({
          offers: await listSelections(db, owner.githubId, retain),
        });
      if (operation === "catalog") {
        const name = new URL(request.url).searchParams.get("name") ?? "";
        const query = parse(catalogSearchSchema, { name, pageSize: 20 });
        const found = await createPostgresCatalog(db).browse(query);
        return answer({
          items: found.items.map(({ id, name }) => ({ id, name })),
        });
      }
      throw new RetailerError("missing");
    }
    if (
      request.headers.get("content-type")?.split(";")[0] !== "application/json"
    )
      throw new RetailerError("invalid");
    const body = await readLimitedJson(request, 16 * 1024).catch(() => {
      throw new RetailerError("invalid");
    });
    switch (operation) {
      case "settings": {
        const input = parse(ownerSettingsSchema, body);
        await quota.configure(input);
        if (!retain) await clearProviderSelections(db, owner.githubId);
        return answer({
          ...(await quota.settings()),
          configured,
          retentionAllowed: retain,
        });
      }
      case "search": {
        if (!configured || !env.SERPAPI_API_KEY)
          throw new RetailerError("disabled");
        return answer(
          await searchRetailers({
            owner: owner.githubId,
            secret: settings.secret,
            db,
            quota,
            query: parse(lookupSchema, body),
            provider: createSerpApiProvider(
              env.SERPAPI_API_KEY,
              env.RETAILER_MAX_RESULTS,
            ),
          }),
        );
      }
      case "select": {
        const input = parse(offerSelectionSchema, body);
        const offer = readOfferTicket(
          input.ticket,
          owner.githubId,
          settings.secret,
        );
        if (
          offer.source.mode !== "external" ||
          (offer.match.status !== "exact" &&
            !(offer.match.status === "probable" && input.acceptProbable))
        )
          throw new RetailerError("invalid");
        const part = await createPostgresCatalog(db).get(offer.componentId);
        if (!part) throw new RetailerError("missing");
        if (retain) await saveSelection(db, owner.githubId, offer);
        return answer({ offer, persistent: retain, part });
      }
      case "manual": {
        const offer = manualOffer(parse(localOfferSchema, body));
        await saveSelection(db, owner.githubId, offer);
        return answer({ offer, persistent: true });
      }
      case "remove": {
        await removeSelection(
          db,
          owner.githubId,
          parse(removeOfferSchema, body).componentId,
        );
        return answer({ ok: true });
      }
      default:
        throw new RetailerError("missing");
    }
  } catch (error) {
    const code = error instanceof RetailerError ? error.code : "unavailable";
    const [status, message] = retailerErrors[code];
    const category =
      code === "quota" || code === "upstream-quota"
        ? "quota"
        : code === "provider" || code === "timeout" || code === "unavailable"
          ? code
          : null;
    const requestId = category
      ? operationalFailure("retailer", category)
      : undefined;
    return Response.json(
      { error: message, code, requestId },
      { status, headers: jsonOptions },
    );
  }
}

export const GET = handle;
export const POST = handle;
