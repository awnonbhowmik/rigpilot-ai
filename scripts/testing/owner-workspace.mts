import { execFile, spawn } from "node:child_process";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { createOwnerAuth } from "@/lib/auth/config";
import { applyRolePolicy } from "@/lib/database/role-policy";

const binaries = process.argv[2];
if (!binaries)
  throw new Error("Pass a directory containing PostgreSQL initdb and pg_ctl.");
const run = promisify(execFile);
const trial = await mkdtemp(join(tmpdir(), "rigpilot-owner-test-"));
const cluster = join(trial, "database");
const pgCtl = join(resolve(binaries), "pg_ctl");
await run(join(resolve(binaries), "initdb"), [
  "-D",
  cluster,
  "-A",
  "trust",
  "-U",
  "postgres",
  "--no-locale",
]);
await run(pgCtl, [
  "-D",
  cluster,
  "-l",
  join(trial, "postgres.log"),
  "-o",
  `-h 127.0.0.1 -p 55483 -k ${trial}`,
  "-w",
  "start",
]);

const origin = "http://127.0.0.1:3103";
const ownerId = "9876543";
const secret = "fixture-secret-for-testing-rigpilot-only-longer-than-32";
const clientId = "fixture-github-client";
const clientSecret = "fixture-github-secret";
const admin = postgres("postgres://postgres@127.0.0.1:55483/postgres", {
  max: 1,
});
const database = drizzle(admin);
await migrate(database, { migrationsFolder: "drizzle" });
await database.execute(
  sql`INSERT INTO authorized_owner(github_id) VALUES (${ownerId})`,
);
await admin.unsafe("CREATE ROLE rigpilot_private_runtime LOGIN");
const reader = {
  async query<Row extends Record<string, unknown>>(
    statement: Parameters<typeof database.execute>[0],
  ) {
    return [...(await database.execute<Row>(statement))];
  },
};
await applyRolePolicy(reader, "runtime");
const auth = createOwnerAuth(
  { origin, ownerId, secret, clientId, clientSecret },
  database,
  reader,
  async () => Response.json({ id: Number(ownerId), login: "synthetic-owner" }),
);
const originalFetch = globalThis.fetch;
const cookieName = "better-auth.session_token";
globalThis.fetch = async (input) => {
  if (String(input) !== "https://github.com/login/oauth/access_token")
    throw new Error("Unexpected test OAuth request");
  return Response.json({
    access_token: "synthetic-token",
    token_type: "bearer",
  });
};
const cookies = [];
try {
  for (let index = 0; index < 3; index++) {
    const login = await auth.handler(
      new Request(origin + "/api/auth/sign-in/social", {
        method: "POST",
        headers: { Origin: origin, "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "github", callbackURL: "/settings" }),
      }),
    );
    const response = new URL((await login.json()).url);
    const stateCookie = login.headers
      .getSetCookie()
      .map((item) => item.split(";")[0])
      .join("; ");
    const callback = await auth.handler(
      new Request(
        origin +
          "/api/auth/callback/github?code=fixture&state=" +
          encodeURIComponent(response.searchParams.get("state") ?? ""),
        { headers: { Cookie: stateCookie } },
      ),
    );
    const session = callback.headers
      .getSetCookie()
      .map((item) => item.split(";")[0])
      .find((item) => item.startsWith(cookieName + "="));
    if (!session)
      throw new Error(
        "The synthetic owner OAuth flow did not create a session.",
      );
    cookies.push(session.slice(cookieName.length + 1));
  }
} finally {
  globalThis.fetch = originalFetch;
}
await admin.end();
const output = join(trial, "sessions.json");
await writeFile(output, JSON.stringify(cookies), { mode: 0o600 });
const next = spawn(
  process.execPath,
  [
    resolve("node_modules/next/dist/bin/next"),
    "dev",
    "--webpack",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3103",
  ],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      CONTEXT: "dev",
      NODE_ENV: "development",
      AUTH_BASE_URL: origin,
      AUTH_SECRET: secret,
      OWNER_GITHUB_ID: ownerId,
      GITHUB_CLIENT_ID: clientId,
      GITHUB_CLIENT_SECRET: clientSecret,
      PRIVATE_DATABASE_URL:
        "postgres://rigpilot_private_runtime@127.0.0.1:55483/postgres",
      RETAILER_LIVE_ENABLED: "false",
      RETAILER_RESULT_RETENTION: "none",
      SERPAPI_API_KEY: "",
      AI_CLOUD_ENABLED: "false",
      OLLAMA_BASE_URL: "",
      DATABASE_ADMIN_URL: "",
      DATABASE_URL: "",
      CATALOG_BACKEND: "sample",
    },
  },
);
console.log(
  `Set RIGPILOT_OWNER_E2E_FIXTURE to ${output} and run the owner Playwright scenario.`,
);
process.on("SIGINT", () => next.kill("SIGINT"));
process.on("SIGTERM", () => next.kill("SIGTERM"));
await new Promise<void>((done) => next.once("exit", () => done()));
await run(pgCtl, ["-D", cluster, "-w", "stop"]);
