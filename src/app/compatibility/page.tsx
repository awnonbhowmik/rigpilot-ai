import type { Metadata } from "next";
import { ManualCompatibility } from "@/features/compatibility/manual-compatibility";
import { CompatibilityDemo } from "@/features/compatibility/compatibility-demo";
import { CompatibilityOptions } from "@/features/compatibility/compatibility-options";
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
