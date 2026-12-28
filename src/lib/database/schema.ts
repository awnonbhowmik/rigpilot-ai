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
import type {
  BuildConfiguration,
  Component,
  RetailerOffer,
} from "@/types/domain";

export const catalogDatasets = pgTable(
  "catalog_datasets",
  {
    provider: text().notNull(),
    revision: text().notNull(),
    repository: text().notNull(),
    license: text().notNull(),
    retrievedAt: timestamp("retrieved_at", { withTimezone: true }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.provider, table.revision] })],
);

export const catalogComponents = pgTable(
  "catalog_components",
  {
    id: text().primaryKey(),
    kind: text().notNull(),
    specification: jsonb().$type<Component>().notNull(),
    retrievedAt: timestamp({ withTimezone: true }).notNull(),
    provider: text(),
    revision: text(),
    sourceRef: text("source_ref"),
    nameKey: text("name_key"),
    manufacturer: text(),
    manufacturerKey: text("manufacturer_key"),
    searchText: text("search_text"),
    importedAt: timestamp("imported_at", { withTimezone: true }),
  },
  (table) => [
    foreignKey({
      columns: [table.provider, table.revision],
      foreignColumns: [catalogDatasets.provider, catalogDatasets.revision],
    }),
    unique("catalog_components_source_ref_unique").on(
      table.provider,
      table.sourceRef,
    ),
    check(
      "catalog_components_kind_check",
      sql`${table.kind} IN ('cpu','gpu','motherboard','memory','storage','psu','case','cooling')`,
    ),
    check(
      "catalog_components_identity_check",
      sql`(${table.specification}->>'id' = ${table.id} and ${table.specification}->>'kind' = ${table.kind}) IS TRUE`,
    ),
    check(
      "catalog_components_provenance_check",
      sql`(
    (${table.provider} is null and ${table.revision} is null and ${table.sourceRef} is null)
    or (${table.provider} is not null and ${table.revision} is not null and ${table.sourceRef} is not null
      and ${table.nameKey} is not null and ${table.manufacturerKey} is not null and ${table.searchText} is not null
      and ${table.importedAt} is not null
      and (${table.specification}->'source'->>'provider' = ${table.provider}) IS TRUE
      and (${table.specification}->'source'->>'revision' = ${table.revision}) IS TRUE
      and (${table.specification}->'source'->>'reference' = ${table.sourceRef}) IS TRUE)
  )`,
    ),
    index("catalog_components_name_idx").on(
      table.provider,
      table.revision,
      table.nameKey,
      table.id,
    ),
    index("catalog_components_category_name_idx").on(
      table.provider,
      table.revision,
      table.kind,
      table.nameKey,
      table.id,
    ),
    index("catalog_components_manufacturer_idx").on(
      table.provider,
      table.revision,
      table.manufacturerKey,
      table.id,
    ),
  ],
);

export const catalogImportRuns = pgTable(
  "catalog_import_runs",
  {
    id: uuid().primaryKey(),
    provider: text().notNull(),
    revision: text().notNull(),
    startedAt: timestamp("started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    status: text().notNull().default("running"),
    summary: jsonb(),
  },
  (table) => [
    foreignKey({
      columns: [table.provider, table.revision],
      foreignColumns: [catalogDatasets.provider, catalogDatasets.revision],
    }),
    check(
      "catalog_import_runs_status_check",
      sql`${table.status} IN ('running','complete','failed')`,
    ),
    index("catalog_import_runs_revision_idx").on(
      table.provider,
      table.revision,
      table.startedAt,
    ),
  ],
);

export const catalogImportIssues = pgTable(
  "catalog_import_issues",
  {
    runId: uuid("run_id")
      .notNull()
      .references(() => catalogImportRuns.id),
    position: integer().notNull(),
    category: text().notNull(),
    sourcePath: text("source_path").notNull(),
    kind: text().notNull(),
    reason: text().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.runId, table.position, table.kind] }),
    check(
      "catalog_import_issues_kind_check",
      sql`${table.kind} IN ('duplicate','incomplete','rejected')`,
    ),
  ],
);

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
