import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Badge({
  className,
  tone = "neutral",
  ...props
}: ComponentProps<"span"> & {
  tone?: "neutral" | "purple" | "green" | "amber" | "blue";
}) {
  return (
    <span
      data-slot="badge"
      className={cn("badge", `badge-${tone}`, className)}
      {...props}
    />
  );
}
