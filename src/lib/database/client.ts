import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { serverEnvironment } from "@/lib/security/environment";
import * as schema from "./schema";

// The application connection uses a role with read-only catalog access.
export function createDatabase(signal?: AbortSignal) {
  const url = serverEnvironment().DATABASE_URL;
  if (!url) throw new Error("Database integration has no server configuration");
  return drizzle(neon(url, { fetchOptions: { signal } }), { schema });
}
