import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { createOwnerAuth } from "@/lib/auth/config";
import { authorizedUser } from "@/lib/auth/owner";
import { localAdmin } from "../../scripts/catalog/database";

const origin = "https://rigpilot.example";
const allowed = "123456";
const settings = {
  origin,
  ownerId: allowed,
  secret: "fixture-owner-secret-at-least-32-characters",
  clientId: "fixture-client",
  clientSecret: "fixture-client-secret",
};
let pg: PGlite;
beforeAll(async () => {
  pg = await PGlite.create();
  await migrate(drizzle(pg), { migrationsFolder: "drizzle" });
  await pg.query("INSERT INTO authorized_owner (github_id) VALUES ($1)", [
    allowed,
  ]);
}, 20_000);
afterAll(async () => pg?.close());
afterEach(() => vi.unstubAllGlobals());

function cookieHeader(response: Response) {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .filter(Boolean)
    .join("; ");
}

async function oauth(auth: ReturnType<typeof createOwnerAuth>) {
  const init = await auth.handler(
    new Request(`${origin}/api/auth/sign-in/social`, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "github", callbackURL: "/settings" }),
    }),
  );
  expect(init.status).toBe(200);
  const data = (await init.json()) as { url: string };
  const authorization = new URL(data.url);
  expect(authorization.hostname).toBe("github.com");
  expect(authorization.searchParams.get("scope") ?? "").not.toContain("repo");
  expect(authorization.searchParams.get("scope") ?? "").not.toContain("email");
  const state = authorization.searchParams.get("state");
  expect(state).toBeTruthy();
  return auth.handler(
    new Request(
      `${origin}/api/auth/callback/github?code=fixture-code&state=${encodeURIComponent(state ?? "")}`,
      {
        headers: { Cookie: cookieHeader(init) },
      },
    ),
  );
}

it("authorizes only the immutable GitHub identity and uses expiring revocable database sessions", async () => {
  const db = localAdmin(pg);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: URL | string) => {
      expect(String(url)).toBe("https://github.com/login/oauth/access_token");
      return Response.json({
        access_token: "mock-access-token",
        token_type: "bearer",
        scope: "",
      });
    }),
  );
  let githubId = 999999;
  const userInfo = vi.fn(async () =>
    Response.json({ id: githubId, login: "same-name-at-both-logins" }),
  );
  const auth = createOwnerAuth(settings, drizzle(pg), db, userInfo);
  const denied = await oauth(auth);
  expect(denied.headers.get("location")).toContain("/settings?signin=failed");
  expect(await db.query(sql`SELECT id FROM auth_user`)).toEqual([]);
  expect(await db.query(sql`SELECT id FROM auth_account`)).toEqual([]);
  githubId = Number(allowed);
  const authorized = await oauth(auth);
  expect(new URL(authorized.headers.get("location") ?? "", origin).href).toBe(
    origin + "/settings",
  );
  const cookie = authorized.headers
    .getSetCookie()
    .find((value) => value.startsWith("__Secure-better-auth.session_token="));
  expect(cookie).toMatch(/HttpOnly/i);
  expect(cookie).toMatch(/SameSite=Lax/i);
  expect(cookie).toMatch(/; Secure/i);
  const sessionHeaders = new Headers({ Cookie: cookieHeader(authorized) });
  const session = await auth.api.getSession({ headers: sessionHeaders });
  expect(session?.user.name).toBe("RigPilot owner");
  expect(await authorizedUser(db, allowed, session?.user.id ?? "")).toBe(true);
  expect(
    await db.query(
      sql`SELECT account_id, access_token, refresh_token FROM auth_account`,
    ),
  ).toEqual([{ account_id: allowed, access_token: null, refresh_token: null }]);
  await db.query(
    sql`UPDATE auth_session SET expires_at=now()-interval '1 minute'`,
  );
  expect(await auth.api.getSession({ headers: sessionHeaders })).toBeNull();

  const again = await oauth(auth);
  const signed = new Headers({ Cookie: cookieHeader(again) });
  expect(await auth.api.getSession({ headers: signed })).toBeTruthy();
  const revoked = await auth.handler(
    new Request(`${origin}/api/auth/sign-out`, {
      method: "POST",
      headers: {
        Cookie: cookieHeader(again),
        Origin: origin,
        "Content-Type": "application/json",
      },
      body: "{}",
    }),
  );
  expect(revoked.status).toBe(200);
  expect(await auth.api.getSession({ headers: signed })).toBeNull();
  expect(await db.query(sql`SELECT id FROM auth_session`)).toEqual([]);
}, 20_000);
