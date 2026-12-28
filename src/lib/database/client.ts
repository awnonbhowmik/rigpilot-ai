import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { serverEnvironment } from "@/lib/security/environment";
import * as schema from "./schema";

// Phase 1 never calls this function. Future callers must authorize access first.
export function createDatabase() {
  const url = serverEnvironment().DATABASE_URL;
  if (!url) throw new Error("Database integration has no server configuration");
  return drizzle(neon(url), { schema });
}
