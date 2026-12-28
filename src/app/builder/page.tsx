import type { Metadata } from "next";
import { RequirementsForm } from "@/components/builder/requirements-form";
import { PageHeading } from "@/components/layout/page-heading";

export const metadata: Metadata = { title: "AI Builder" };

export default function BuilderPage() {
  return (
    <>
      <PageHeading
        title="AI Builder"
        description="Turn your workload and budget into a structured PC build brief."
      />
      <RequirementsForm />
    </>
  );
}
