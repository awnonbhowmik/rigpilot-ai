import type { Metadata } from "next";
import { DealFilters } from "@/components/dashboard/deal-filters";
import { PageHeading } from "@/components/layout/page-heading";

export const metadata: Metadata = { title: "Deal Finder" };
export default function DealsPage() {
  return (
    <>
      <PageHeading
        title="Deal Finder"
        description="Filter sample offers and review how shipping preferences affect results."
      />
      <DealFilters />
    </>
  );
}
