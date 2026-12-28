import { loadEnvConfig } from "@next/env";
import { writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import type { Component } from "@/types/domain";
import manifest from "../../data/buildcores/manifest.json";
import { openPinnedSource } from "./source";
import { processCatalog, type ImportIssue } from "./pipeline";
import { catalogStats, importCatalog } from "./store";
import { selectedPaths } from "./selection";
import { openAdminDatabase } from "./database";

async function main() {
  loadEnvConfig(process.cwd(), true);
  const {
    positionals: [command],
    values,
  } = parseArgs({
    allowPositionals: true,
    options: {
      local: { type: "boolean" },
      source: { type: "string" },
      snapshot: { type: "string" },
      selection: { type: "string" },
    },
  });
  if (
    !command ||
    !["dry-run", "import", "migrate", "stats"].includes(command)
  ) {
    throw new Error("Use dry-run, import, migrate, or stats");
  }
  const read =
    command === "dry-run" || command === "import"
      ? await openPinnedSource(values.source ?? ".rigpilot/opendb")
      : undefined;
  const paths = read ? await selectedPaths(values.selection) : manifest.paths;
  if (command === "dry-run" && read) {
    const parts: Component[] = [];
    const issues: ImportIssue[] = [];
    const summary = await processCatalog(paths, read, {
      async write(batch) {
        if (values.snapshot) parts.push(...batch);
        return { imported: batch.length, updated: 0, unchanged: 0 };
      },
      async issues(batch) {
        issues.push(...batch);
      },
    });
    if (values.snapshot) {
      await writeFile(values.snapshot, JSON.stringify(parts, null, 2) + "\n");
    }
    console.log(
      JSON.stringify(
        { dryRun: true, revision: manifest.revision, summary, issues },
        null,
        2,
      ),
    );
    if (summary.rejected) process.exitCode = 1;
    return;
  }
  const admin = await openAdminDatabase(values.local ?? false);
  try {
    if (command === "migrate") {
      await admin.migrate();
      console.log("Catalog migrations applied");
    } else if (command === "stats") {
      console.log(JSON.stringify(await catalogStats(admin.db), null, 2));
    } else if (read) {
      console.log(
        JSON.stringify(await importCatalog(admin.db, read, paths), null, 2),
      );
    }
  } finally {
    await admin.close();
  }
}

main().catch((error: unknown) => {
  const details =
    error instanceof Error &&
    /^(Set DATABASE_ADMIN_URL|Use dry-run|The pinned upstream)/.test(
      error.message,
    )
      ? error.message
      : "Catalog operation failed. Check the database role, migration state, or pinned source checkout.";
  console.error(details);
  process.exitCode = 1;
});
