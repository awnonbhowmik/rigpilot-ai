import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { retailerResultSchema, type RetailerResult } from "@/schemas/retailer";
import { RetailerError } from "./errors";

const payloadSchema = z.object({
  ownerId: z.string(),
  expires: z.int(),
  offer: retailerResultSchema,
});

function signature(payload: string, secret: string) {
  return createHmac("sha256", secret)
    .update("rigpilot-offer-v1.")
    .update(payload)
    .digest();
}

export function issueOfferTicket(
  offer: RetailerResult,
  ownerId: string,
  secret: string,
  now = Date.now(),
) {
  const expires = Math.min(
    now + 600_000,
    Date.parse(offer.source.expiresAt ?? ""),
  );
  if (!Number.isFinite(expires) || expires <= now)
    throw new RetailerError("missing");
  const payload = Buffer.from(
    JSON.stringify({ ownerId, expires, offer }),
  ).toString("base64url");
  return `${payload}.${signature(payload, secret).toString("base64url")}`;
}

export function readOfferTicket(
  ticket: string,
  ownerId: string,
  secret: string,
  now = Date.now(),
) {
  const match = /^([A-Za-z0-9_-]{1,9700})\.([A-Za-z0-9_-]{43})$/.exec(ticket);
  if (!match) throw new RetailerError("invalid");
  const supplied = Buffer.from(match[2], "base64url");
  const expected = signature(match[1], secret);
  if (
    supplied.length !== expected.length ||
    !timingSafeEqual(supplied, expected)
  )
    throw new RetailerError("invalid");
  let payload;
  try {
    payload = payloadSchema.safeParse(
      JSON.parse(Buffer.from(match[1], "base64url").toString("utf8")),
    );
  } catch {
    throw new RetailerError("invalid");
  }
  if (!payload.success || payload.data.ownerId !== ownerId)
    throw new RetailerError("forbidden");
  if (payload.data.expires <= now) throw new RetailerError("missing");
  return payload.data.offer;
}
