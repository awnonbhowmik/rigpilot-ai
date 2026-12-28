import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <Card className="empty-state">
      <span className="tile tile-purple">
        <Icon size={23} />
      </span>
      <h2>{title}</h2>
      <p>{description}</p>
      {action}
    </Card>
  );
}
