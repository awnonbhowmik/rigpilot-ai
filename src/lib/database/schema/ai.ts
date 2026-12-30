import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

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
