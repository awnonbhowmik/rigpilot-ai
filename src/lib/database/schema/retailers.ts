import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import type { RetailerOffer, UserPreferences } from "@/types/domain";
import { catalogComponents } from "./catalog";
import { authorizedOwner } from "./auth";

export const retailerOffers = pgTable(
  "retailer_offers",
  {
    id: text().primaryKey(),
    componentId: text()
      .notNull()
      .references(() => catalogComponents.id),
    retailerId: text().notNull(),
    priceCents: bigint({ mode: "number" }).notNull(),
    details: jsonb().$type<RetailerOffer>().notNull(),
    retrievedAt: timestamp({ withTimezone: true }).notNull(),
  },
  (table) => [index("retailer_offers_component_idx").on(table.componentId)],
);

export const providerUsage = pgTable(
  "provider_usage",
  {
    provider: text().notNull(),
    periodStartsAt: timestamp({ withTimezone: true }).notNull(),
    requests: integer().notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.provider, table.periodStartsAt] })],
);

export const retailerControl = pgTable(
  "retailer_control",
  {
    provider: text().primaryKey(),
    enabled: boolean().notNull().default(false),
    preferences: jsonb().$type<UserPreferences>(),
    cacheSeconds: integer("cache_seconds").notNull().default(0),
    cooldownUntil: timestamp("cooldown_until", { withTimezone: true }),
  },
  (table) => [
    check("retailer_control_provider", sql`${table.provider} = 'serpapi'`),
    check(
      "retailer_control_cache_seconds",
      sql`${table.cacheSeconds} between 0 and 900`,
    ),
  ],
);

export const retailerUsageWindow = pgTable(
  "retailer_usage_window",
  {
    provider: text()
      .notNull()
      .references(() => retailerControl.provider),
    period: text().notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    requests: integer().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.provider, table.period, table.startsAt] }),
    check(
      "retailer_usage_window_period",
      sql`${table.period} in ('hour','month')`,
    ),
    check(
      "retailer_usage_window_requests",
      sql`${table.requests} between 0 and 200`,
    ),
  ],
);

export const retailerSearchCache = pgTable(
  "retailer_search_cache",
  {
    key: text().primaryKey(),
    componentId: text("component_id")
      .notNull()
      .references(() => catalogComponents.id),
    lease: uuid(),
    leaseUntil: timestamp("lease_until", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    payload: jsonb(),
  },
  (table) => [
    check("retailer_search_cache_key", sql`${table.key} ~ '^[0-9a-f]{64}$'`),
    index("retailer_search_cache_lease_idx").on(table.leaseUntil),
    index("retailer_search_cache_expiry_idx").on(table.expiresAt),
  ],
);

export const retailerReservation = pgTable(
  "retailer_reservation",
  {
    id: uuid().primaryKey(),
    provider: text()
      .notNull()
      .references(() => retailerControl.provider),
    key: text().notNull(),
    stage: text().notNull(),
    reservedAt: timestamp("reserved_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "retailer_reservation_stage",
      sql`${table.stage} in ('shopping','product')`,
    ),
    index("retailer_reservation_provider_idx").on(
      table.provider,
      table.reservedAt,
    ),
  ],
);

export const ownerBuildOffer = pgTable(
  "owner_build_offer",
  {
    githubId: text("github_id")
      .notNull()
      .references(() => authorizedOwner.githubId),
    componentId: text("component_id").notNull(),
    offer: jsonb().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
  },
  (table) => [
    primaryKey({ columns: [table.githubId, table.componentId] }),
    index("owner_build_offer_expires_idx").on(table.expiresAt),
  ],
);
