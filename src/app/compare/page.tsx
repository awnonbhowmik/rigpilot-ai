import type { Metadata } from "next";
import { demoBuilds } from "@/config/demo";
import { formatCents } from "@/lib/validation/money";
import { PageHeading } from "@/components/layout/page-heading";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "Build Comparison" };
export default function ComparePage() {
  return (
    <>
      <PageHeading
        title="Build Comparison"
        description="Compare estimated costs, budgets, and compatibility status across sample builds."
      />
      <div className="comparison-grid">
        {demoBuilds.map((build) => (
          <Card className="feature-card" key={build.id} id={build.id}>
            <h2>{build.name}</h2>
            <p className="muted">{build.description}</p>
            <Badge tone={build.tone}>{build.status}</Badge>
            <dl className="detail-list">
              <div>
                <dt>Estimated parts</dt>
                <dd>{formatCents(build.priceCents)}</dd>
              </div>
              <div>
                <dt>Budget</dt>
                <dd>{formatCents(build.budgetCents)}</dd>
              </div>
              <div>
                <dt>Remaining</dt>
                <dd>{formatCents(build.budgetCents - build.priceCents)}</dd>
              </div>
            </dl>
          </Card>
        ))}
      </div>
    </>
  );
}
