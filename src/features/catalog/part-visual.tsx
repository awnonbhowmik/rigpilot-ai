"use client";

import { useCallback, useState } from "react";
import type { Component } from "@/types/domain";
import type { Accessory } from "@/lib/hardware/accessories";
import {
  resolveAccessoryVisual,
  resolveHardwareVisual,
  type HardwareVisual,
} from "@/lib/hardware/visuals";

export function HardwareFigure({
  visual,
  compact = false,
  className = "",
}: {
  visual: HardwareVisual;
  compact?: boolean;
  className?: string;
}) {
  const [unavailable, setUnavailable] = useState<string>();
  const photo = visual.photo;
  const photoPath = compact ? photo?.asset.thumbnailPath : photo?.asset.path;
  const usePhoto = photo && photoPath !== unavailable;
  const asset = usePhoto ? photo.asset : visual.figure;
  const path = usePhoto ? photoPath : visual.figure.path;
  const checkLoadedImage = useCallback(
    (image: HTMLImageElement | null) => {
      if (photoPath && image?.complete && !image.naturalWidth)
        setUnavailable(photoPath);
    },
    [photoPath],
  );
  const scope = usePhoto
    ? photo.scope === "reference"
      ? "reference"
      : (photo.asset.origin ?? "photograph")
    : visual.demonstration
      ? "demonstration"
      : "illustration";
  const labels = {
    reference: ["Reference photo", "Ref."],
    illustration: ["Illustration", "Illus."],
    demonstration: ["Demo illustration", "Demo"],
    "manufacturer-render": ["Manufacturer render", "Render"],
    "owner-provided": ["Owner-provided image", "Owner"],
    photograph: ["", ""],
  };
  const [label, shortLabel] = labels[scope];
  return (
    <div
      className={`part-visual${compact ? " part-visual-compact" : ""}${className ? ` ${className}` : ""}`}
      data-visual={scope}
    >
      {/* Local reviewed assets are served at their intended size. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        key={path}
        ref={usePhoto ? checkLoadedImage : undefined}
        src={path}
        alt={label ? `${label} of ${asset.alt}` : asset.alt}
        width={asset.width}
        height={asset.height}
        loading="lazy"
        decoding="async"
        onError={usePhoto ? () => setUnavailable(photoPath) : undefined}
      />
      {label && (
        <span className="part-visual-reference" title={label}>
          {compact ? shortLabel : label}
        </span>
      )}
    </div>
  );
}

export function PartVisual({
  kind,
  part,
  compact = false,
}: {
  kind: Component["kind"];
  part?: Component;
  compact?: boolean;
}) {
  return (
    <HardwareFigure
      visual={resolveHardwareVisual(kind, part)}
      compact={compact}
    />
  );
}

export function AccessoryVisual({
  part,
  compact = false,
}: {
  part?: Accessory;
  compact?: boolean;
}) {
  return (
    <HardwareFigure
      visual={resolveAccessoryVisual(part)}
      compact={compact}
      className={compact ? "" : "accessory-photo"}
    />
  );
}
