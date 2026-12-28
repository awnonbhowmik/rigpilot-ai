import {
  bigserial,
  bigint,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import type {
  BuildConfiguration,
  Component,
  RetailerOffer,
} from "@/types/domain";

export const catalogComponents = pgTable("catalog_components", {
  id: text().primaryKey(),
  kind: text().notNull(),
  specification: jsonb().$type<Component>().notNull(),
  retrievedAt: timestamp({ withTimezone: true }).notNull(),
});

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

export const priceObservations = pgTable(
  "price_observations",
  {
    id: bigserial({ mode: "bigint" }).primaryKey(),
    componentId: text()
      .notNull()
      .references(() => catalogComponents.id),
    retailerId: text().notNull(),
    priceCents: bigint({ mode: "number" }).notNull(),
    observedAt: timestamp({ withTimezone: true }).notNull(),
  },
  (table) => [
    index("price_observations_lookup_idx").on(
      table.componentId,
      table.observedAt,
    ),
  ],
);

export const savedBuilds = pgTable("saved_builds", {
  id: text().primaryKey(),
  configuration: jsonb().$type<BuildConfiguration>().notNull(),
  updatedAt: timestamp({ withTimezone: true }).notNull(),
});

export const providerUsage = pgTable(
  "provider_usage",
  {
    provider: text().notNull(),
    periodStartsAt: timestamp({ withTimezone: true }).notNull(),
    requests: integer().notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.provider, table.periodStartsAt] })],
);
