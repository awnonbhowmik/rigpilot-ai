"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { trackingRequest } from "@/components/tracking/client";
import type { readDatabaseReadiness } from "@/lib/database/readiness";

type Detail = Awaited<ReturnType<typeof readDatabaseReadiness>> & {
  catalogBackend: "sample" | "demo" | "postgres";
  curatedParts: number;
  evidenceVersion: string;
  retailerConfigured: boolean;
  runtimeGrants: boolean | null;
  hourly: { remaining: number; limit: number } | null;
  monthly: { remaining: number; limit: number } | null;
};

const guide = `https://github.com/awnonbhowmik/rigpilot-ai/blob/${process.env.RIGPILOT_BUILD_REVISION || "main"}/docs/production/deployment.md`;

export function SetupReadiness({ owner }: { owner: boolean }) {
  const [detail, setDetail] = useState<Detail>();
  const [state, setState] = useState<"idle" | "loading" | "failed">("idle");
  async function check() {
    setDetail(undefined);
    setState("loading");
    try {
      setDetail(await trackingRequest<Detail>("view=diagnostics"));
      setState("idle");
    } catch {
      setState("failed");
    }
  }

  const rows = detail
    ? [
        [
          "Owner and database",
          detail.ownerConfigured
            ? "Authenticated with the configured owner and database."
            : "Review the authorized owner row.",
        ],
        [
          "Schema",
          detail.schema
            ? `Objects verified through ${detail.expectedMigration}. Check the migration journal as administrator.`
            : `Apply the reviewed migrations. Missing ${[...detail.missingTables, ...detail.missingIndexes].join(", ")}.`,
        ],
        [
          "Runtime permissions",
          detail.runtimeGrants
            ? "Required runtime permissions verified. Use the administrative audit for role isolation."
            : "Apply and audit the restricted database grants.",
        ],
        [
          "Hardware catalog",
          `${detail.catalogBackend} backend · ${detail.curatedParts} curated parts · ${detail.catalog.records ?? "unknown"} canonical rows. Import the pinned catalog for broader search and live matching.`,
        ],
        [
          "Compatibility",
          `Evidence revision ${detail.evidenceVersion}. Review unresolved checks for each configuration.`,
        ],
        [
          "Shopping provider",
          detail.retailerConfigured && detail.quota.enabled
            ? "Enabled for explicit owner searches. Free-plan and quota checks run before a live search."
            : "Live search is disabled. Verify the Free account and follow the setup guide before activation.",
        ],
        [
          "Local request allowance",
          detail.hourly && detail.monthly
            ? `${detail.hourly.remaining}/${detail.hourly.limit} hourly · ${detail.monthly.remaining}/${detail.monthly.limit} monthly. A component search can use two requests.`
            : "Quota counters unavailable. Verify the provider tables and grants.",
        ],
        [
          "Benchmark dataset",
          `${detail.benchmark.revision} · bundled rendering aggregates available.`,
        ],
        [
          "Private tracking",
          detail.tracking
            ? `${detail.tracking.savedBuilds} saved builds. Open My Builds to resume your work.`
            : "Verify the private workspace schema and role.",
        ],
      ]
    : [];
  return (
    <Card className="feature-card">
      <h2>Production setup</h2>
      <p>
        Use the catalog, local requirements interpretation, compatibility
        checker and optimizer without signing in. Owner records require GitHub
        sign-in and PostgreSQL. Live offers also require SerpApi Free.
      </p>
      {owner && (
        <Button
          type="button"
          variant="outline"
          onClick={() => void check()}
          disabled={state === "loading"}
        >
          {state === "loading"
            ? "Checking readiness…"
            : "Check workspace readiness"}
        </Button>
      )}
      {state === "failed" && (
        <p role="alert" className="form-error">
          Readiness is unavailable. Verify your session, database connection and
          migrations in the deployment guide.
        </p>
      )}
      {detail && (
        <dl className="detail-list" aria-label="Owner readiness">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="draft-controls">
        <a className="section-link" href={guide}>
          Production deployment and recovery guide
        </a>
        {owner && (
          <Link className="section-link" href="/builds">
            My Builds
          </Link>
        )}
      </div>
    </Card>
  );
}
