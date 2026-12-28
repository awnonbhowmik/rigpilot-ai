import type { Metadata } from "next";
import { FlaskConical } from "lucide-react";
import { PageHeading } from "@/components/layout/page-heading";
import { RetailerSettings } from "@/components/layout/retailer-settings";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = { title: "Settings" };
export default function SettingsPage() {
  return (
    <>
      <PageHeading
        title="Settings"
        description="Set retailer and shipping preferences for your demo workspace."
      />
      <div className="feature-grid">
        <RetailerSettings />
        <Card className="feature-card feature-output">
          <h2>
            <FlaskConical size={19} /> Provider access
          </h2>
          <Badge tone="purple">Demo mode</Badge>
          <p>
            AI, retailer, and database integrations are disabled. Retailer
            preferences are stored in this browser and applied to sample offers.
          </p>
        </Card>
      </div>
    </>
  );
}
