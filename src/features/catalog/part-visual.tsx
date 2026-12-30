"use client";

import { useCallback, useState } from "react";
import type { Component } from "@/types/domain";
import type { Accessory } from "@/lib/hardware/accessories";
import {
  displayHardwareVisual,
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
  const { path, alt, scope, label, shortLabel, width, height, fallback } =
    displayHardwareVisual(visual, compact, unavailable);
  const checkLoadedImage = useCallback(
    (image: HTMLImageElement | null) => {
      if (image?.complete && !image.naturalWidth) setUnavailable(path);
    },
    [path],
  );
  return (
    <div
      className={`part-visual${compact ? " part-visual-compact" : ""}${className ? ` ${className}` : ""}`}
      data-visual={scope}
    >
      {/* Local reviewed assets are served at their intended size. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        key={path}
        ref={!fallback ? checkLoadedImage : undefined}
        src={path}
        alt={alt}
        width={width}
        height={height}
        loading="lazy"
        decoding="async"
        onError={!fallback ? () => setUnavailable(path) : undefined}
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
