import { loadEnvConfig } from "@next/env";
import { writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import type { Component } from "@/types/domain";
import manifest from "../../data/catalog/manifest.json";
import { fullPinnedPaths, openPinnedSource } from "./source";
import { processCatalog, type ImportIssue } from "./pipeline";
import { catalogStats, importCatalog } from "./store";
import { selectedPaths } from "./selection";
import { openAdminDatabase } from "../database/catalog";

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
      full: { type: "boolean" },
      directory: { type: "string" },
    },
  });
  if (
    !command ||
    !["dry-run", "import", "migrate", "stats"].includes(command)
  ) {
    throw new Error("Use dry-run, import, migrate, or stats");
  }
  if (
    (values.full &&
      (values.selection ||
        values.snapshot ||
        !["dry-run", "import"].includes(command))) ||
    (values.directory && !values.local) ||
    (values.full && command === "import" && values.local && !values.directory)
  )
    throw new Error(
      "Use dry-run or import --full without --selection or --snapshot. A local full import needs --directory for a disposable database.",
    );
  const directory = values.source ?? ".rigpilot/opendb";
  const read =
    command === "dry-run" || command === "import"
      ? await openPinnedSource(directory)
      : undefined;
  const paths = values.full
    ? await fullPinnedPaths(directory)
    : read
      ? await selectedPaths(values.selection)
      : manifest.paths;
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
    if (summary.rejected && !values.full) process.exitCode = 1;
    return;
  }
  const admin = await openAdminDatabase(
    values.local ?? false,
    values.directory,
  );
  try {
    if (command === "migrate") {
      await admin.migrate();
      console.log("Catalog migrations applied");
    } else if (command === "stats") {
      console.log(JSON.stringify(await catalogStats(admin.db), null, 2));
    } else if (read) {
      const began = performance.now();
      const result = await importCatalog(admin.db, read, paths);
      console.log(
        JSON.stringify(
          { ...result, durationMs: Math.round(performance.now() - began) },
          null,
          2,
        ),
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
