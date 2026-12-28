"use client";

import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/layout/empty-state";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <EmptyState
      icon={CircleAlert}
      title="Workspace unavailable"
      description="Something went wrong while loading this page."
      action={<Button onClick={reset}>Try again</Button>}
    />
  );
}
