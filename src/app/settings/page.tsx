import type { Metadata } from "next";
import { FlaskConical } from "lucide-react";
import { authSettings, getOwner } from "@/lib/auth/auth.server";
import { PageHeading } from "@/components/layout/page-heading";
import { RetailerSettings } from "@/components/layout/retailer-settings";
import { OwnerAccess } from "@/features/shopping/owner-access";
import { OwnerRetailerSettings } from "@/features/shopping/owner-settings";
import { AiProviderSettings } from "@/features/builder/ai-provider-settings";
import { Card } from "@/components/ui/card";
import { SetupReadiness } from "@/features/owner/setup-readiness";

export const metadata: Metadata = { title: "Settings" };
export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const owner = Boolean(await getOwner());
  const failed = (await searchParams).signin === "failed";
  return (
    <>
      <PageHeading
        title="Settings"
        description="Manage retailer preferences, owner access, and free API limits."
      />
      <div className="feature-grid">
        {owner ? <OwnerRetailerSettings /> : <RetailerSettings />}
        <Card className="feature-card feature-output">
          <h2>
            <FlaskConical size={19} /> Owner access
          </h2>
          <OwnerAccess
            signedIn={owner}
            configured={Boolean(authSettings())}
            failed={failed}
          />
        </Card>
        <AiProviderSettings owner={owner} />
        <SetupReadiness owner={owner} />
      </div>
    </>
  );
}
