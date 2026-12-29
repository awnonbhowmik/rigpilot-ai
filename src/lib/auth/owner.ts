import { sql } from "drizzle-orm";
import { z } from "zod";
import type { CatalogSqlReader } from "@/features/catalog/model/sql-reader";

const githubProfile = z.looseObject({
  id: z.union([z.int().positive(), z.string().regex(/^[1-9][0-9]{0,19}$/)]),
});

export function githubIdentity(input: unknown, allowedId: string) {
  const parsed = githubProfile.safeParse(input);
  return parsed.success && String(parsed.data.id) === allowedId
    ? { ...parsed.data, id: allowedId }
    : null;
}

export async function ownerEnabled(db: CatalogSqlReader, githubId: string) {
  const rows = await db.query(
    sql`SELECT 1 FROM authorized_owner WHERE github_id=${githubId} AND enabled`,
  );
  return rows.length === 1;
}

export async function authorizedUser(
  db: CatalogSqlReader,
  githubId: string,
  userId: string,
) {
  const rows =
    await db.query(sql`SELECT 1 FROM authorized_owner o JOIN auth_account a
    ON a.account_id=o.github_id WHERE o.github_id=${githubId} AND o.enabled AND a.provider_id='github' AND a.user_id=${userId}`);
  return rows.length === 1;
}
