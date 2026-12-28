import { CodeXml, Gamepad2, Monitor } from "lucide-react";
import Link from "next/link";
import { demoBuilds } from "@/config/demo";
import { formatCents } from "@/lib/validation/money";
import { Badge } from "@/components/ui/badge";

const icons = { gaming: Gamepad2, development: CodeXml, linux: Monitor };

export function BuildList() {
  return (
    <ul className="record-list">
      {demoBuilds.map((build) => {
        const Icon = icons[build.id];
        return (
          <li key={build.id}>
            <Link
              className="record-row record-link"
              href={`/compare#${build.id}`}
            >
              <span
                className={`tile tile-${build.id === "gaming" ? "purple" : build.id === "development" ? "blue" : "neutral"}`}
              >
                <Icon size={18} />
              </span>
              <div className="record-text">
                <strong>{build.name}</strong>
                <small>{build.description}</small>
              </div>
              <Badge tone={build.tone} className="build-badge">
                {build.status}
              </Badge>
              <span className="record-price">
                <strong>{formatCents(build.priceCents)}</strong>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
