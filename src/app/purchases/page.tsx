import type { Metadata } from "next";
import { ClipboardList } from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeading } from "@/components/layout/page-heading";

export const metadata: Metadata = { title: "Purchase Tracker" };
export default function PurchasesPage() {
  return (
    <>
      <PageHeading
        title="Purchase Tracker"
        description="Review the costs of parts you’ve purchased."
      />
      <EmptyState
        icon={ClipboardList}
        title="No purchases recorded"
        description="Purchase tracking will become available with persistent inventory."
      />
    </>
  );
}
