import { sql } from "drizzle-orm";
import {
  bigserial,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { authorizedOwner } from "./auth";
import { savedBuilds, ownerInventory } from "./tracking";

export const benchmarkDataset = pgTable(
  "benchmark_dataset",
  {
    id: text().primaryKey(),
    license: text().notNull(),
    manifest: jsonb().notNull(),
  },
  (table) => [
    check("benchmark_dataset_open_license", sql`${table.license} = 'CC0-1.0'`),
  ],
);

export const benchmarkAggregate = pgTable(
  "benchmark_aggregate",
  {
    id: text().primaryKey(),
    datasetId: text("dataset_id")
      .notNull()
      .references(() => benchmarkDataset.id),
    componentId: text("component_id").notNull(),
    identityKey: text("identity_key").notNull(),
    suite: text().notNull(),
    suiteVersion: text("suite_version").notNull(),
    test: text().notNull(),
    data: jsonb().notNull(),
  },
  (table) => [
    index("benchmark_by_component").on(
      table.componentId,
      table.suite,
      table.suiteVersion,
      table.test,
    ),
    index("benchmark_by_identity").on(
      table.identityKey,
      table.suite,
      table.suiteVersion,
    ),
    check(
      "benchmark_open_evidence",
      sql`(${table.data}->'source'->>'license' = 'CC0-1.0' AND ${table.data}->'evidence'->>'classification' = 'community') IS TRUE`,
    ),
  ],
);

export const benchmarkImport = pgTable("benchmark_import", {
  id: bigserial({ mode: "bigint" }).primaryKey(),
  datasetId: text("dataset_id")
    .notNull()
    .references(() => benchmarkDataset.id),
  report: jsonb().notNull(),
  importedAt: timestamp("imported_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const ownerSystem = pgTable(
  "owner_system",
  {
    ownerId: text("owner_id")
      .notNull()
      .references(() => authorizedOwner.githubId),
    id: uuid().notNull(),
    buildId: text("build_id"),
    data: jsonb().notNull(),
    revision: integer().notNull().default(1),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.ownerId, table.id] }),
    foreignKey({
      name: "system_saved_build",
      columns: [table.ownerId, table.buildId],
      foreignColumns: [savedBuilds.ownerId, savedBuilds.id],
    }).onDelete("set null"),
    check("system_revision_positive", sql`${table.revision} > 0`),
  ],
);

export const ownerSystemInventory = pgTable(
  "owner_system_inventory",
  {
    ownerId: text("owner_id").notNull(),
    systemId: uuid("system_id").notNull(),
    inventoryId: uuid("inventory_id").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.ownerId, table.inventoryId] }),
    foreignKey({
      name: "system_inventory_system",
      columns: [table.ownerId, table.systemId],
      foreignColumns: [ownerSystem.ownerId, ownerSystem.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "system_inventory_stock",
      columns: [table.ownerId, table.inventoryId],
      foreignColumns: [ownerInventory.ownerId, ownerInventory.id],
    }),
  ],
);

export const personalBenchmark = pgTable(
  "personal_benchmark",
  {
    ownerId: text("owner_id").notNull(),
    id: uuid().notNull(),
    systemId: uuid("system_id").notNull(),
    data: jsonb().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.ownerId, table.id] }),
    foreignKey({
      name: "personal_benchmark_system",
      columns: [table.ownerId, table.systemId],
      foreignColumns: [ownerSystem.ownerId, ownerSystem.id],
    }).onDelete("cascade"),
    index("personal_benchmark_by_system").on(
      table.ownerId,
      table.systemId,
      table.createdAt,
    ),
    check(
      "personal_benchmark_source",
      sql`(${table.data}->'source'->>'mode' = 'user' AND ${table.data}->'evidence'->>'classification' IN ('owner-measured','owner-estimate')) IS TRUE`,
    ),
  ],
);

export const ownerEnergy = pgTable(
  "owner_energy",
  {
    ownerId: text("owner_id")
      .notNull()
      .references(() => authorizedOwner.githubId),
    id: uuid().notNull(),
    data: jsonb().notNull(),
    revision: integer().notNull().default(1),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.ownerId, table.id] }),
    check("energy_revision_positive", sql`${table.revision} > 0`),
  ],
);

export const ownerOwnership = pgTable(
  "owner_ownership",
  {
    ownerId: text("owner_id")
      .notNull()
      .references(() => authorizedOwner.githubId),
    id: uuid().notNull(),
    data: jsonb().notNull(),
    revision: integer().notNull().default(1),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.ownerId, table.id] }),
    check("ownership_revision_positive", sql`${table.revision} > 0`),
  ],
);
