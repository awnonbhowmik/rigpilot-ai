import type { Metadata } from "next";
import { getOwner } from "@/lib/auth/auth.server";
import { RequirementsForm } from "@/components/builder/requirements-form";
import { PageHeading } from "@/components/layout/page-heading";

export const metadata: Metadata = { title: "AI Builder" };

export default async function BuilderPage() {
  const owner = Boolean(await getOwner());
  return (
    <>
      <PageHeading
        title="AI Builder"
        description="Turn your workload and budget into a structured PC build brief."
      />
      <RequirementsForm owner={owner} />
    </>
  );
}
