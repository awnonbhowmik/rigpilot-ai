import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getOwner } from "@/lib/auth/auth.server";
import type { Metadata } from "next";
import { PageHeading } from "@/components/layout/page-heading";
import { OptimizerComparison } from "@/components/optimizer/results";

export const metadata: Metadata = { title: "Build Comparison" };
export default async function ComparePage() {
  const owner = await getOwner();
  return (
    <>
      <PageHeading
        title="Build Comparison"
        description="Compare the parts, costs and evidence for up to three generated configurations."
        actions={
          owner ? (
            <Button asChild variant="outline">
              <Link href="/builds">Compare saved builds</Link>
            </Button>
          ) : undefined
        }
      />
      <div className="draft-controls">
        <Button asChild variant="outline">
          <Link href="/upgrade">Compare with existing hardware</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/ownership">Compare ownership costs</Link>
        </Button>
      </div>
      <OptimizerComparison />
    </>
  );
}
