import type { Metadata } from "next";
import { Boxes } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeading } from "@/components/layout/page-heading";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "My Hardware" };
export default function InventoryPage() {
  return (
    <>
      <PageHeading
        title="My Hardware"
        description="Keep track of parts you own and plan to reuse."
      />
      <EmptyState
        icon={Boxes}
        title="No hardware recorded"
        description="Inventory storage arrives with the catalog and tracking milestones."
        action={
          <Button asChild variant="outline">
            <Link href="/builder/manual">Browse sample parts</Link>
          </Button>
        }
      />
    </>
  );
}
