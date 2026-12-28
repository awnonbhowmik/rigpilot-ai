import type { Metadata } from "next";
import { CompatibilityDemo } from "@/components/builder/compatibility-demo";
import { PageHeading } from "@/components/layout/page-heading";

export const metadata: Metadata = { title: "Compatibility Checker" };
export default function CompatibilityPage() {
  return (
    <>
      <PageHeading
        title="Compatibility Checker"
        description="Explore how fixture checks report matching, mismatched, and incomplete specifications."
      />
      <CompatibilityDemo />
    </>
  );
}
