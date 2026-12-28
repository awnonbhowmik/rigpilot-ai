import type { Metadata } from "next";
import { ManualCompatibility } from "@/components/builder/manual-compatibility";
import { CompatibilityDemo } from "@/components/builder/compatibility-demo";
import { CompatibilityOptions } from "@/components/builder/compatibility-options";
import { PageHeading } from "@/components/layout/page-heading";

export const metadata: Metadata = { title: "Compatibility Checker" };
export default function CompatibilityPage() {
  return (
    <>
      <PageHeading
        title="Compatibility Checker"
        description="Review your draft build and explore compatibility outcomes with demo examples."
      />
      <CompatibilityOptions />
      <ManualCompatibility />
      <CompatibilityDemo />
    </>
  );
}
