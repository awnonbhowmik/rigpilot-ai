"use client";

import { useCallback, useState } from "react";
import type { Component } from "@/types/domain";
import { ImageCredit } from "./image-credit";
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
  showCredit = false,
}: {
  visual: HardwareVisual;
  compact?: boolean;
  className?: string;
  showCredit?: boolean;
}) {
  const [unavailable, setUnavailable] = useState<ReadonlySet<string>>();
  const {
    path,
    alt,
    scope,
    label,
    shortLabel,
    width,
    height,
    attribution,
    fallback,
  } = displayHardwareVisual(visual, compact, unavailable);
  const markUnavailable = useCallback(() => {
    setUnavailable((previous) => new Set(previous).add(path));
  }, [path]);
  const checkLoadedImage = useCallback(
    (image: HTMLImageElement | null) => {
      if (image?.complete && !image.naturalWidth) markUnavailable();
    },
    [markUnavailable],
  );
  const figure = (
    <div
      className={`part-visual${compact ? " part-visual-compact" : ""}${className ? ` ${className}` : ""}`}
      data-visual={scope}
    >
      {/* Local illustrations are served at their intended size. */}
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
        onError={!fallback ? markUnavailable : undefined}
      />
      {label && (
        <span className="part-visual-label" title={label}>
          {compact ? shortLabel : label}
        </span>
      )}
    </div>
  );
  return showCredit ? (
    <figure className="hardware-image-detail">
      {figure}
      {attribution && (
        <figcaption>
          <ImageCredit attribution={attribution} />
        </figcaption>
      )}
    </figure>
  ) : (
    figure
  );
}

export function PartVisual({
  kind,
  part,
  compact = false,
  showCredit = false,
}: {
  kind: Component["kind"];
  part?: Component;
  compact?: boolean;
  showCredit?: boolean;
}) {
  return (
    <HardwareFigure
      visual={resolveHardwareVisual(kind, part)}
      compact={compact}
      showCredit={showCredit}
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
      className={compact ? "" : "accessory-visual"}
    />
  );
}
