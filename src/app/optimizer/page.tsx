import type { Metadata } from "next";
import { getOwner } from "@/lib/auth/auth.server";
import { PageHeading } from "@/components/layout/page-heading";
import { OptimizerWorkspace } from "@/components/optimizer/workspace";

export const metadata: Metadata = { title: "Build Optimizer" };

export default async function OptimizerPage() {
  const owner = Boolean(await getOwner());
  return (
    <>
      <PageHeading
        title="Build Optimizer"
        description="Generate configurations from your confirmed requirements, then review compatibility and cost evidence."
      />
      <OptimizerWorkspace owner={owner} />
    </>
  );
}
