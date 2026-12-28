import type { Metadata } from "next";
import { Bell } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeading } from "@/components/layout/page-heading";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Price Watchlist" };
export default function WatchlistPage() {
  return (
    <>
      <PageHeading
        title="Price Watchlist"
        description="Follow the prices of parts you’re considering."
      />
      <EmptyState
        icon={Bell}
        title="No watched parts"
        description="Price tracking and alerts are planned for the tracking milestone."
        action={
          <Button asChild variant="outline">
            <Link href="/deals">Browse sample deals</Link>
          </Button>
        }
      />
    </>
  );
}
