import { sql } from "drizzle-orm";
import {
  bigserial,
  bigint,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import type { BuildConfiguration } from "@/types/domain";
import { catalogComponents } from "./catalog";
import { authorizedOwner } from "./auth";

export const priceObservations = pgTable(
  "price_observations",
  {
    id: bigserial({ mode: "bigint" }).primaryKey(),
    componentId: text().references(() => catalogComponents.id),
    retailerId: text().notNull(),
    priceCents: bigint({ mode: "number" }).notNull(),
    observedAt: timestamp({ withTimezone: true }).notNull(),
    ownerId: text("owner_id").references(() => authorizedOwner.githubId),
    privateId: uuid("private_id"),
    componentKey: text("component_key"),
    data: jsonb(),
  },
  (table) => [
    index("price_observations_lookup_idx").on(
      table.componentId,
      table.observedAt,
    ),
    unique("price_observations_private_identity").on(
      table.ownerId,
      table.privateId,
    ),
    index("price_observations_private_lookup").on(
      table.ownerId,
      table.componentKey,
      table.observedAt,
    ),
    check(
      "price_observations_owner_source",
      sql`(
      (${table.ownerId} IS NULL AND ${table.privateId} IS NULL AND ${table.data} IS NULL AND ${table.componentId} IS NOT NULL)
      OR (${table.ownerId} IS NOT NULL AND ${table.privateId} IS NOT NULL AND ${table.componentKey} IS NOT NULL
        AND (${table.data}->>'source' = 'owner') IS TRUE)) AND ${table.priceCents} >= 0`,
    ),
  ],
);

export const savedBuilds = pgTable(
  "saved_builds",
  {
    id: text().primaryKey(),
    configuration: jsonb().$type<BuildConfiguration>().notNull(),
    updatedAt: timestamp({ withTimezone: true }).notNull(),
    ownerId: text("owner_id").references(() => authorizedOwner.githubId),
    revision: integer().notNull().default(1),
  },
  (table) => [
    unique("saved_builds_owner_identity").on(table.ownerId, table.id),
    index("saved_builds_owner_recent").on(table.ownerId, table.updatedAt),
    check("saved_builds_revision_positive", sql`${table.revision} > 0`),
  ],
);

export const buildRevisions = pgTable(
  "build_revision",
  {
    ownerId: text("owner_id").notNull(),
    buildId: text("build_id").notNull(),
    revision: integer().notNull(),
    data: jsonb().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.ownerId, table.buildId, table.revision] }),
    foreignKey({
      columns: [table.ownerId, table.buildId],
      foreignColumns: [savedBuilds.ownerId, savedBuilds.id],
    }).onDelete("cascade"),
    check("build_revision_positive", sql`${table.revision} > 0`),
  ],
);

export const ownerPurchases = pgTable(
  "owner_purchase",
  {
    ownerId: text("owner_id")
      .notNull()
      .references(() => authorizedOwner.githubId),
    id: uuid().notNull(),
    buildId: text("build_id"),
    status: text().notNull(),
    data: jsonb().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.ownerId, table.id] }),
    foreignKey({
      columns: [table.ownerId, table.buildId],
      foreignColumns: [savedBuilds.ownerId, savedBuilds.id],
    }),
    index("owner_purchase_build").on(table.ownerId, table.buildId),
    check(
      "owner_purchase_status",
      sql`${table.status} in ('planned','ordered','shipped','delivered','installed','returned','cancelled')`,
    ),
  ],
);

export const ownerAdjustments = pgTable(
  "owner_purchase_adjustment",
  {
    ownerId: text("owner_id").notNull(),
    id: uuid().notNull(),
    purchaseId: uuid("purchase_id").notNull(),
    data: jsonb().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.ownerId, table.id] }),
    foreignKey({
      columns: [table.ownerId, table.purchaseId],
      foreignColumns: [ownerPurchases.ownerId, ownerPurchases.id],
    }),
    index("owner_purchase_adjustment_purchase").on(
      table.ownerId,
      table.purchaseId,
    ),
  ],
);

export const ownerInventory = pgTable(
  "owner_inventory",
  {
    ownerId: text("owner_id")
      .notNull()
      .references(() => authorizedOwner.githubId),
    id: uuid().notNull(),
    purchaseId: uuid("purchase_id"),
    data: jsonb().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.ownerId, table.id] }),
    unique("owner_inventory_delivery_once").on(table.ownerId, table.purchaseId),
    foreignKey({
      columns: [table.ownerId, table.purchaseId],
      foreignColumns: [ownerPurchases.ownerId, ownerPurchases.id],
    }),
    check(
      "owner_inventory_quantity",
      sql`((${table.data}->>'quantity')::integer between 0 and 100) IS TRUE`,
    ),
  ],
);

export const inventoryAllocation = pgTable(
  "inventory_allocation",
  {
    ownerId: text("owner_id").notNull(),
    buildId: text("build_id").notNull(),
    inventoryId: uuid("inventory_id").notNull(),
    quantity: integer().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.ownerId, table.buildId, table.inventoryId] }),
    foreignKey({
      columns: [table.ownerId, table.buildId],
      foreignColumns: [savedBuilds.ownerId, savedBuilds.id],
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.ownerId, table.inventoryId],
      foreignColumns: [ownerInventory.ownerId, ownerInventory.id],
    }),
    index("inventory_allocation_inventory").on(
      table.ownerId,
      table.inventoryId,
    ),
    check(
      "inventory_allocation_quantity",
      sql`${table.quantity} between 1 and 100`,
    ),
  ],
);

export const ownerWatches = pgTable(
  "owner_watch",
  {
    ownerId: text("owner_id")
      .notNull()
      .references(() => authorizedOwner.githubId),
    id: uuid().notNull(),
    componentKey: text("component_key").notNull(),
    data: jsonb().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.ownerId, table.id] }),
    unique("owner_watch_component").on(table.ownerId, table.componentKey),
  ],
);

export const trackingPreferences = pgTable("tracking_preference", {
  ownerId: text("owner_id")
    .primaryKey()
    .references(() => authorizedOwner.githubId),
  alerts: jsonb().notNull(),
});

export const ownerAlerts = pgTable(
  "owner_alert",
  {
    ownerId: text("owner_id")
      .notNull()
      .references(() => authorizedOwner.githubId),
    id: uuid().notNull(),
    eventKey: text("event_key").notNull(),
    data: jsonb().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.ownerId, table.id] }),
    unique("owner_alert_dedup").on(table.ownerId, table.eventKey),
    index("owner_alert_recent").on(table.ownerId, table.updatedAt),
  ],
);
