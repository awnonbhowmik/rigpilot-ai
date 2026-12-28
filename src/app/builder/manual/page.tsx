import { componentSchema } from "@/schemas/domain";
import sample from "../../../../public/catalog-data/sample.json";
import { getOwner } from "@/lib/auth/auth.server";
import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import { ManualBuilder } from "@/components/builder/manual-builder";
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
          <Button asChild>
            <Link href="/catalog">
              <Search size={16} /> Browse hardware
            </Link>
          </Button>
        }
      />
      <ManualBuilder
        owner={owner}
        sample={sample.map((part) => componentSchema.parse(part))}
      />
    </>
  );
}
