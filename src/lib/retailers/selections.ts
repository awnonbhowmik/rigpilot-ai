import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import {
  retailerResultSchema,
  type LocalOffer,
  type RetailerResult,
} from "@/schemas/retailer";
import type { PrivateStore } from "./quota";
import { RetailerError } from "./errors";
import { retailerDestination, safeWebUrl } from "./urls";
import { retailers } from "@/config/retailers";

export function manualOffer(
  input: LocalOffer,
  now = new Date(),
): RetailerResult {
  const url = safeWebUrl(input.url);
  if (input.url && !url) throw new RetailerError("invalid");
  const checkedAt = new Date(
    input.checkedAt.length === 10
      ? `${input.checkedAt}T00:00:00.000Z`
      : input.checkedAt,
  );
  if (!Number.isFinite(checkedAt.valueOf()) || checkedAt > now)
    throw new RetailerError("invalid");
  const id = `manual-${randomUUID()}`;
  const retailerId =
    retailerDestination(input.url)?.id ??
    retailers.find(({ name, id }) =>
      [name.toLowerCase(), id].includes(input.retailer.toLowerCase()),
    )?.id ??
    `manual:${input.retailer}`;
  return retailerResultSchema.parse({
    id,
    componentId: input.componentId,
    title: input.retailer,
    retailerId,
    seller: input.seller,
    url: url?.href,
    priceCents: input.priceCents,
    currency: "USD",
    taxCents: input.taxCents,
    checkedQuantity: input.checkedQuantity,
    condition: input.condition,
    availability: input.availability,
    marketplace: input.marketplace,
    shippingCents: input.shippingCents,
    homeDelivery: input.homeDelivery,
    deliveryZip: input.deliveryZip,
    shippingStatus:
      input.shippingCents === 0 && input.homeDelivery
        ? input.deliveryZip && input.checkedFreeDelivery
          ? "confirmed-free"
          : "conditional-free"
        : input.shippingCents
          ? "paid"
          : "unknown",
    shippingNote: "Owner-entered shipping estimate per item.",
    match: {
      status: input.exactProduct ? "exact" : "probable",
      evidence: [
        input.exactProduct
          ? "Exact product reported by the owner."
          : "Owner-entered price and specifications are unverified.",
      ],
    },
    source: {
      provider: "owner-entry",
      reference: id,
      mode: "user",
      retrievedAt: checkedAt.toISOString(),
    },
  });
}

export async function listSelections(
  db: PrivateStore,
  owner: string,
  retain = true,
) {
  const results = await db.query<{
    offer: unknown;
  }>(sql`SELECT offer FROM owner_build_offer WHERE github_id=${owner}
    AND (expires_at IS NULL OR (expires_at > now() AND ${retain})) ORDER BY updated_at DESC LIMIT 100`);
  return results.flatMap(
    ({ offer }) => retailerResultSchema.safeParse(offer).data ?? [],
  );
}

export async function saveSelection(
  db: PrivateStore,
  owner: string,
  offer: RetailerResult,
) {
  await db.transaction(async (tx) => {
    await tx.query(sql`SELECT pg_advisory_xact_lock(427341, 207149)`);
    await tx.query(
      sql`DELETE FROM owner_build_offer WHERE github_id=${owner} AND expires_at <= now()`,
    );
    const [size] = await tx.query<{
      count: number;
    }>(sql`SELECT count(*)::integer AS count FROM owner_build_offer
      WHERE github_id=${owner} AND component_id<>${offer.componentId}`);
    if (size.count >= 100) throw new RetailerError("invalid");
    await tx.query(sql`INSERT INTO owner_build_offer (github_id,component_id,offer,expires_at)
      VALUES (${owner},${offer.componentId},${JSON.stringify(offer)}::jsonb,${offer.source.expiresAt ?? null}::timestamptz)
      ON CONFLICT(github_id,component_id) DO UPDATE SET offer=excluded.offer,expires_at=excluded.expires_at,updated_at=now()`);
  });
}

export async function removeSelection(
  db: PrivateStore,
  owner: string,
  component: string,
) {
  await db.query(
    sql`DELETE FROM owner_build_offer WHERE github_id=${owner} AND component_id=${component}`,
  );
}

export async function clearProviderSelections(db: PrivateStore, owner: string) {
  await db.query(
    sql`DELETE FROM owner_build_offer WHERE github_id=${owner} AND expires_at IS NOT NULL`,
  );
}
