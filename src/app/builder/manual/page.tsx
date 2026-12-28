import type { Metadata } from "next";
import { ManualDemo } from "@/components/builder/manual-demo";
import { PageHeading } from "@/components/layout/page-heading";

export const metadata: Metadata = { title: "Manual Builder" };

export default function ManualBuilderPage() {
  return (
    <>
      <PageHeading
        title="Manual Builder"
        description="Select demonstration parts and see how the cost estimate changes."
      />
      <ManualDemo />
    </>
  );
}
