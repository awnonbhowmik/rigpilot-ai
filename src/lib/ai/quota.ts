import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { CatalogSqlReader } from "@/features/catalog/model/sql-reader";
import { AiError } from "./errors";

export type AiLimits = {
  minute: number;
  day: number;
  month: number;
  tokens: number;
};
type Store = CatalogSqlReader & {
  transaction<T>(work: (reader: CatalogSqlReader) => Promise<T>): Promise<T>;
};
type Control = {
  enabled: boolean;
  cooldown_until: Date | string | null;
  now: Date | string;
};
type Counts = {
  minute: number;
  day: number;
  month: number;
  tokens: number;
  active: number;
  duplicate: number;
  oldest: Date | string | null;
};
const pacific = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Los_Angeles",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function midnightPacific(day: string, offset = 0) {
  const utc = new Date(`${day}T00:00:00Z`).getTime() + offset * 86400_000;
  const afterSeven = new Date(utc + 7 * 3600_000);
  const expected = new Date(utc).toISOString().slice(0, 10);
  // Los Angeles currently uses UTC-07 or UTC-08 at each midnight, including DST transition dates.
  return pacific.format(afterSeven) === expected
    ? afterSeven
    : new Date(utc + 8 * 3600_000);
}

export function periods(at: Date) {
  const day = pacific.format(at);
  return {
    minute: new Date(at.getTime() - 60_000),
    day: midnightPacific(day),
    dayReset: midnightPacific(day, 1),
    month: new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth())),
    monthReset: new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1)),
  };
}

function effectiveLimits(value: AiLimits): AiLimits {
  const capped = {
    minute: Math.min(2, value.minute),
    day: Math.min(10, value.day),
    month: Math.min(100, value.month),
    tokens: Math.min(16000, value.tokens),
  };
  if (
    Object.values(capped).some(
      (limit) => !Number.isSafeInteger(limit) || limit < 0,
    )
  )
    throw new AiError("disabled");
  return capped;
}

const timestamp = (date: Date) => date.toISOString();
export function createAiQuota(
  db: Store,
  provider: "gemini",
  requested: AiLimits,
) {
  const limits = effectiveLimits(requested);
  async function control(reader: CatalogSqlReader, lock: boolean) {
    const [row] = await reader.query<Control>(
      sql`SELECT enabled, cooldown_until, clock_timestamp() AS now FROM ai_control WHERE provider = ${provider} ${lock ? sql`FOR UPDATE` : sql``}`,
    );
    if (!row) throw new AiError("unavailable");
    return row;
  }
  async function counts(reader: CatalogSqlReader, now: Date, digest: string) {
    const w = periods(now);
    const minute = timestamp(w.minute);
    const [row] = await reader.query<Counts>(sql`
      SELECT count(*) FILTER (WHERE started_at > ${minute}::timestamptz)::integer AS minute,
        count(*) FILTER (WHERE started_at >= ${timestamp(w.day)}::timestamptz)::integer AS day,
        count(*) FILTER (WHERE started_at >= ${timestamp(w.month)}::timestamptz)::integer AS month,
        coalesce(sum(reserved_tokens) FILTER (WHERE started_at > ${minute}::timestamptz),0)::integer AS tokens,
        count(*) FILTER (WHERE finished_at IS NULL AND lease_until > ${timestamp(now)}::timestamptz)::integer AS active,
        count(*) FILTER (WHERE digest = ${digest} AND started_at > ${minute}::timestamptz)::integer AS duplicate,
        min(started_at) FILTER (WHERE started_at > ${minute}::timestamptz) AS oldest
      FROM ai_request WHERE provider = ${provider} AND started_at >= ${timestamp(new Date(Math.min(w.month.getTime(), w.day.getTime(), w.minute.getTime())))}::timestamptz
    `);
    if (!row) throw new AiError("unavailable");
    return { row, w };
  }

  return {
    async settings() {
      const state = await control(db, false);
      const now = new Date(state.now);
      const { row, w } = await counts(db, now, "");
      return {
        enabled: state.enabled,
        cooldownUntil: state.cooldown_until
          ? new Date(state.cooldown_until).toISOString()
          : null,
        usage: {
          minute: {
            used: row.minute,
            limit: limits.minute,
            reset: row.oldest
              ? new Date(new Date(row.oldest).getTime() + 60_000).toISOString()
              : null,
          },
          day: {
            used: row.day,
            limit: limits.day,
            reset: w.dayReset.toISOString(),
          },
          month: {
            used: row.month,
            limit: limits.month,
            reset: w.monthReset.toISOString(),
          },
          tokens: { used: row.tokens, limit: limits.tokens },
        },
      };
    },
    async configure(enabled: boolean) {
      await db.transaction(async (tx) => {
        await control(tx, true);
        await tx.query(
          sql`UPDATE ai_control SET enabled = ${enabled} WHERE provider = ${provider}`,
        );
      });
    },
    async reserve(digest: string, tokens: number) {
      if (
        !/^[a-f0-9]{64}$/.test(digest) ||
        !Number.isSafeInteger(tokens) ||
        tokens < 1 ||
        tokens > 16000
      )
        throw new AiError("invalid");
      return db.transaction(async (tx) => {
        const state = await control(tx, true);
        if (!state.enabled || Object.values(limits).some((n) => n === 0))
          throw new AiError("disabled");
        // Use a fresh database clock after serialization on the provider row.
        const [{ now: dbTime }] = await tx.query<{ now: Date | string }>(
          sql`SELECT clock_timestamp() AS now`,
        );
        const now = new Date(dbTime);
        if (state.cooldown_until && new Date(state.cooldown_until) > now)
          throw new AiError("cooldown");
        const { row } = await counts(tx, now, digest);
        if (row.duplicate) throw new AiError("duplicate");
        if (row.active) throw new AiError("busy");
        if (
          row.minute >= limits.minute ||
          row.day >= limits.day ||
          row.month >= limits.month ||
          row.tokens + tokens > limits.tokens
        )
          throw new AiError("quota");
        const id = randomUUID();
        const expires = new Date(now.getTime() + 45_000);
        await tx.query(sql`
          INSERT INTO ai_request (id,provider,digest,reserved_tokens,started_at,lease_until)
          VALUES (${id}::uuid,${provider},${digest},${tokens},${timestamp(now)}::timestamptz,${timestamp(expires)}::timestamptz)
        `);
        await tx.query(
          sql`DELETE FROM ai_request WHERE provider = ${provider} AND started_at < ${timestamp(now)}::timestamptz - interval '62 days'`,
        );
        return id;
      });
    },
    async finish(id: string, cooldown?: number) {
      await db.transaction(async (tx) => {
        await control(tx, true);
        await tx.query(
          sql`UPDATE ai_request SET finished_at = clock_timestamp() WHERE provider = ${provider} AND id = ${id}::uuid AND finished_at IS NULL`,
        );
        if (cooldown !== undefined) {
          const seconds = Math.min(3600, Math.max(30, Math.floor(cooldown)));
          await tx.query(sql`
            UPDATE ai_control SET cooldown_until = greatest(cooldown_until, clock_timestamp() + ${seconds} * interval '1 second')
            WHERE provider = ${provider}
          `);
        }
      });
    },
  };
}
