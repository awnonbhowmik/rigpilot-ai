import type { Metadata } from "next";
import Link from "next/link";
import { getOwner } from "@/lib/auth/auth.server";
import { PageHeading } from "@/components/layout/page-heading";
import { Button } from "@/components/ui/button";
import { ShoppingWorkspace } from "@/components/tracking/shopping";

export const metadata: Metadata = { title: "Shopping Plan" };

export default async function ShoppingPage() {
  const owner = Boolean(await getOwner());
  return (
    <>
      <PageHeading
        title="Shopping Plan"
        description="Review what you need, what you already have, and what remains to buy."
        actions={
          <Button asChild variant="outline">
            <Link href="/builder/manual">Back to Manual Builder</Link>
          </Button>
        }
      />
      <ShoppingWorkspace owner={owner} />
    </>
  );
}
