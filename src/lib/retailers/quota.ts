import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { CatalogSqlReader } from "@/features/catalog/model/sql-reader";
import { defaultRetailerPreferences } from "@/config/retailers";
import { userPreferencesSchema } from "@/schemas/domain";
import type { UserPreferences } from "@/types/domain";
import { RetailerError } from "./errors";

export interface PrivateStore extends CatalogSqlReader {
  transaction<T>(run: (database: CatalogSqlReader) => Promise<T>): Promise<T>;
}

type Control = {
  enabled: boolean;
  cache_seconds: number;
  preferences: unknown;
  cooldown_until: Date | string | null;
};
type Lease = { lease: string; key: string };
type Limits = { hourly: number; monthly: number };
type Window = ReturnType<typeof periods>;

export function periods(now: Date) {
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth()));
  const hour = new Date(Math.floor(now.valueOf() / 3_600_000) * 3_600_000);
  return {
    hour: hour.toISOString(),
    month: month.toISOString(),
    hourReset: new Date(hour.valueOf() + 3_600_000).toISOString(),
    monthReset: new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1),
    ).toISOString(),
  };
}

const provider = "serpapi";
async function control(reader: CatalogSqlReader, lock = false) {
  const [row] =
    await reader.query<Control>(sql`SELECT enabled, cache_seconds, preferences, cooldown_until
    FROM retailer_control WHERE provider=${provider} ${lock ? sql`FOR UPDATE` : sql``}`);
  if (!row) throw new RetailerError("disabled");
  return row;
}

function enabled(config: Control, now: Date) {
  if (!config.enabled) throw new RetailerError("disabled");
  if (config.cooldown_until && new Date(config.cooldown_until) > now)
    throw new RetailerError("quota");
}

async function usage(reader: CatalogSqlReader, window: Window) {
  const rows = await reader.query<{
    period: string;
    requests: number;
  }>(sql`SELECT period, requests FROM retailer_usage_window
    WHERE provider=${provider} AND ((period='hour' AND starts_at=${window.hour}::timestamptz)
      OR (period='month' AND starts_at=${window.month}::timestamptz))`);
  return {
    hourly: rows.find((row) => row.period === "hour")?.requests ?? 0,
    monthly: rows.find((row) => row.period === "month")?.requests ?? 0,
  };
}

export function createQuota(
  db: PrivateStore,
  limits: Limits,
  retain: boolean,
  clock?: () => Date,
) {
  async function current(reader: CatalogSqlReader) {
    if (clock) return clock();
    const [row] = await reader.query<{ now: string }>(
      sql`SELECT clock_timestamp()::text AS now`,
    );
    return new Date(row.now);
  }

  return {
    async settings() {
      const config = await control(db);
      const now = await current(db);
      const window = periods(now);
      const used = await usage(db, window);
      return {
        enabled: config.enabled,
        cacheSeconds: retain ? config.cache_seconds : 0,
        preferences:
          userPreferencesSchema.safeParse(config.preferences).data ??
          defaultRetailerPreferences,
        hourly: {
          used: used.hourly,
          remaining: Math.max(0, limits.hourly - used.hourly),
          resetsAt: window.hourReset,
        },
        monthly: {
          used: used.monthly,
          remaining: Math.max(0, limits.monthly - used.monthly),
          resetsAt: window.monthReset,
        },
        cooldownUntil: config.cooldown_until
          ? new Date(config.cooldown_until).toISOString()
          : null,
      };
    },

    async configure(input: {
      enabled: boolean;
      cacheSeconds: number;
      preferences: UserPreferences;
    }) {
      await db.transaction(async (tx) => {
        const previous = await control(tx, true);
        await tx.query(sql`UPDATE retailer_control SET enabled=${input.enabled}, cache_seconds=${retain ? input.cacheSeconds : 0},
          preferences=${JSON.stringify(input.preferences)}::jsonb WHERE provider=${provider}`);
        if (
          !input.enabled ||
          !retain ||
          previous.cache_seconds !== input.cacheSeconds
        ) {
          await tx.query(
            sql`UPDATE retailer_search_cache SET payload=NULL, expires_at=NULL WHERE payload IS NOT NULL`,
          );
        }
      });
    },

    async open(
      key: string,
      componentId: string,
      refresh: boolean,
    ): Promise<Lease | { cached: unknown }> {
      return db.transaction(async (tx) => {
        const config = await control(tx, true);
        const now = await current(tx);
        enabled(config, now);
        const instant = now.toISOString();
        // Retain no expired payload when the owner next uses the live subsystem.
        await tx.query(sql`DELETE FROM retailer_search_cache WHERE (lease_until IS NULL OR lease_until <= ${instant}::timestamptz)
          AND (expires_at IS NULL OR expires_at <= ${instant}::timestamptz)`);
        const [entry] = await tx.query<{
          lease_until: string | null;
          expires_at: string | null;
          payload: unknown;
        }>(
          sql`SELECT lease_until, expires_at, payload FROM retailer_search_cache WHERE key=${key}`,
        );
        if (entry?.lease_until && new Date(entry.lease_until) > now)
          throw new RetailerError("busy");
        if (
          !refresh &&
          retain &&
          config.cache_seconds > 0 &&
          entry?.expires_at &&
          new Date(entry.expires_at) > now &&
          entry.payload
        ) {
          return { cached: entry.payload } as const;
        }
        const used = await usage(tx, periods(now));
        if (used.hourly >= limits.hourly || used.monthly >= limits.monthly)
          throw new RetailerError("quota");
        const [inFlight] = await tx.query<{ count: number }>(
          sql`SELECT count(*)::int AS count FROM retailer_search_cache WHERE lease_until > ${instant}::timestamptz`,
        );
        if (inFlight.count >= 2) throw new RetailerError("busy");
        const lease = randomUUID();
        const leaseUntil = new Date(now.valueOf() + 45_000).toISOString();
        await tx.query(sql`INSERT INTO retailer_search_cache(key,component_id,lease,lease_until) VALUES(${key},${componentId},${lease}::uuid,${leaseUntil}::timestamptz)
          ON CONFLICT(key) DO UPDATE SET lease=excluded.lease, lease_until=excluded.lease_until`);
        return { lease, key } as const;
      });
    },

    async reserve(entry: Lease, stage: "shopping" | "product") {
      return db.transaction(async (tx) => {
        const config = await control(tx, true);
        const now = await current(tx);
        enabled(config, now);
        const instant = now.toISOString();
        const lease = await tx.query(sql`SELECT 1 FROM retailer_search_cache
          WHERE key=${entry.key} AND lease=${entry.lease}::uuid AND lease_until > ${instant}::timestamptz`);
        if (!lease.length) throw new RetailerError("busy");
        const window = periods(now);
        const used = await usage(tx, window);
        if (used.hourly >= limits.hourly || used.monthly >= limits.monthly)
          throw new RetailerError("quota");
        await tx.query(sql`INSERT INTO retailer_usage_window(provider,period,starts_at,requests)
          VALUES(${provider},'hour',${window.hour}::timestamptz,1),(${provider},'month',${window.month}::timestamptz,1)
          ON CONFLICT(provider,period,starts_at) DO UPDATE SET requests=retailer_usage_window.requests+1`);
        await tx.query(sql`INSERT INTO retailer_reservation(id,provider,key,stage,reserved_at)
          VALUES(${randomUUID()}::uuid,${provider},${entry.key},${stage},${instant}::timestamptz)`);
      });
    },

    async finish(entry: Lease, payload?: unknown, upstreamLimited = false) {
      await db.transaction(async (tx) => {
        const config = await control(tx, true);
        const now = await current(tx);
        if (upstreamLimited) {
          const until = new Date(now.valueOf() + 900_000).toISOString();
          await tx.query(
            sql`UPDATE retailer_control SET cooldown_until=greatest(cooldown_until,${until}::timestamptz) WHERE provider=${provider}`,
          );
        }
        if (
          retain &&
          config.enabled &&
          config.cache_seconds > 0 &&
          payload !== undefined
        ) {
          const until = new Date(
            now.valueOf() + config.cache_seconds * 1000,
          ).toISOString();
          await tx.query(sql`UPDATE retailer_search_cache SET lease=NULL,lease_until=NULL,expires_at=${until}::timestamptz,payload=${JSON.stringify(payload)}::jsonb
            WHERE key=${entry.key} AND lease=${entry.lease}::uuid`);
        } else {
          await tx.query(
            sql`DELETE FROM retailer_search_cache WHERE key=${entry.key} AND lease=${entry.lease}::uuid`,
          );
        }
      });
    },
  };
}
