import { optimizerParts } from "@/features/catalog/model/optimizer-pool";
import { getOwner } from "@/lib/auth/auth.server";
import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import { ManualBuilder } from "@/features/builder/manual-builder";
import { PageHeading } from "@/components/layout/page-heading";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Manual Builder" };

export default async function ManualBuilderPage() {
  const owner = Boolean(await getOwner());
  return (
    <>
      <PageHeading
        title="Manual Builder"
        description="Choose components and review a draft saved in this browser."
        actions={
          <div className="draft-controls">
            <Button asChild>
              <Link href="/builder/shopping">Shopping Plan</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/catalog">
                <Search size={16} /> Browse hardware
              </Link>
            </Button>
          </div>
        }
      />
      <ManualBuilder owner={owner} sample={optimizerParts} />
    </>
  );
}
