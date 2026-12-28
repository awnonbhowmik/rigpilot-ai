import { sql } from "drizzle-orm";
import {
  bigserial,
  bigint,
  boolean,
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
  UserPreferences,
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

export const providerUsage = pgTable(
  "provider_usage",
  {
    provider: text().notNull(),
    periodStartsAt: timestamp({ withTimezone: true }).notNull(),
    requests: integer().notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.provider, table.periodStartsAt] })],
);

export const authorizedOwner = pgTable(
  "authorized_owner",
  {
    githubId: text("github_id").primaryKey(),
    singleton: boolean().notNull().default(true).unique(),
    enabled: boolean().notNull().default(true),
  },
  (table) => [
    check("authorized_owner_one_seat", sql`${table.singleton} = true`),
    check(
      "authorized_owner_github_id",
      sql`${table.githubId} ~ '^[1-9][0-9]{0,19}$'`,
    ),
  ],
);

export const authUser = pgTable("auth_user", {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean("email_verified").notNull(),
  image: text(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
});

export const authAccount = pgTable(
  "auth_account",
  {
    id: text().primaryKey(),
    accountId: text("account_id")
      .notNull()
      .references(() => authorizedOwner.githubId),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    scope: text(),
    password: text(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    unique("auth_account_github_identity").on(
      table.providerId,
      table.accountId,
    ),
    index("auth_account_user_idx").on(table.userId),
    check("auth_account_github_only", sql`${table.providerId} = 'github'`),
    check(
      "auth_account_no_credentials",
      sql`${table.accessToken} is null and ${table.refreshToken} is null and ${table.idToken} is null and ${table.password} is null`,
    ),
  ],
);

export const authSession = pgTable(
  "auth_session",
  {
    id: text().primaryKey(),
    token: text().notNull().unique(),
    userId: text("user_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("auth_session_user_idx").on(table.userId),
    index("auth_session_expiry_idx").on(table.expiresAt),
  ],
);

export const authVerification = pgTable(
  "auth_verification",
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("auth_verification_identifier_idx").on(table.identifier)],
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

export const aiControl = pgTable(
  "ai_control",
  {
    provider: text("provider").primaryKey(),
    enabled: boolean("enabled").notNull().default(false),
    cooldownUntil: timestamp("cooldown_until", { withTimezone: true }),
  },
  (table) => [
    check("ai_control_provider", sql`${table.provider} IN ('gemini')`),
  ],
);

export const aiRequest = pgTable(
  "ai_request",
  {
    id: uuid("id").primaryKey(),
    provider: text("provider")
      .notNull()
      .references(() => aiControl.provider),
    digest: text("digest").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    leaseUntil: timestamp("lease_until", { withTimezone: true }).notNull(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    reservedTokens: integer("reserved_tokens").notNull(),
  },
  (table) => [
    index("ai_request_provider_time").on(table.provider, table.startedAt),
    check(
      "ai_request_reserved_tokens",
      sql`${table.reservedTokens} BETWEEN 1 AND 16000`,
    ),
    check("ai_request_digest", sql`length(${table.digest}) = 64`),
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
