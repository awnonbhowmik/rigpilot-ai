"use client";

import { useState } from "react";
import { partIcons } from "./part-visual-icons";
import type { Component } from "@/types/domain";
import { categoryLabels } from "@/lib/catalog/categories";

export function PartVisual({
  kind,
  part,
  compact = false,
}: {
  kind: Component["kind"];
  part?: Component;
  compact?: boolean;
}) {
  const [unavailable, setUnavailable] = useState<string>();
  const asset =
    part?.source.mode === "external" ? part.productImage : undefined;
  const Icon = partIcons[kind];
  return (
    <div
      className={`part-visual part-visual-${kind}${compact ? " part-visual-compact" : ""}`}
    >
      {asset && unavailable !== asset.path ? (
        // Reviewed local originals are served directly to avoid a paid transformation.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={asset.path}
          alt={asset.alt}
          width={asset.width}
          height={asset.height}
          loading="lazy"
          decoding="async"
          onError={() => setUnavailable(asset.path)}
        />
      ) : (
        <Icon aria-hidden="true" strokeWidth={1.25} />
      )}
      {!compact && <span aria-hidden="true">{categoryLabels[kind]}</span>}
    </div>
  );
}
