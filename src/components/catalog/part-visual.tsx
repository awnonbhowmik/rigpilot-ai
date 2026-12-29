"use client";

import { useCallback, useState } from "react";
import { partIcons } from "./part-visual-icons";
import type { Component } from "@/types/domain";
import { categoryLabels } from "@/lib/catalog/categories";
import { productImage } from "@/lib/hardware/images";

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
  const asset = productImage(part);
  const path = (compact ? asset?.thumbnailPath : undefined) ?? asset?.path;
  const checkLoadedImage = useCallback(
    (image: HTMLImageElement | null) => {
      if (path && image?.complete && !image.naturalWidth) setUnavailable(path);
    },
    [path],
  );
  const Icon = partIcons[kind];
  return (
    <div
      className={`part-visual part-visual-${kind}${compact ? " part-visual-compact" : ""}`}
    >
      {asset && path && unavailable !== path ? (
        // Reviewed local originals are served directly to avoid a paid transformation.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={checkLoadedImage}
          src={path}
          alt={asset.alt}
          width={asset.width}
          height={asset.height}
          loading="lazy"
          decoding="async"
          onError={() => setUnavailable(path)}
        />
      ) : (
        <Icon aria-hidden="true" strokeWidth={1.25} />
      )}
      {!compact && <span aria-hidden="true">{categoryLabels[kind]}</span>}
    </div>
  );
}
