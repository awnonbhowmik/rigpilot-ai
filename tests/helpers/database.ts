import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";

export async function openMigratedDatabase() {
  const database = await PGlite.create();
  try {
    await migrate(drizzle(database), { migrationsFolder: "drizzle" });
    return database;
  } catch (error) {
    await database.close();
    throw error;
  }
}
