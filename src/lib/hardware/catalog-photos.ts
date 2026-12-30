import { z } from "zod";
import type { Accessory } from "@/lib/hardware/accessories";
import {
  productImage,
  reviewedPhotoSchema,
  type CatalogPhoto,
} from "@/lib/hardware/images";
import type { Component } from "@/types/domain";
import manifest from "../../../data/hardware/reference-images-v1.json";

type ReferenceId = keyof typeof manifest;
export const referenceImages = z
  .record(
    z.enum(Object.keys(manifest) as ReferenceId[]),
    reviewedPhotoSchema.safeExtend({
      sourceTitle: reviewedPhotoSchema.shape.sourceTitle.unwrap(),
      reviewedAt: reviewedPhotoSchema.shape.reviewedAt.unwrap(),
    }),
  )
  .parse(manifest);

const examples = {
  AM4: "opendb-7564da71-725e-4a56-9d79-d80377b7a92f",
  AM5: "opendb-6b03b443-7b22-491c-b301-7e2a285359df",
  intel: "opendb-19fbd8f2-a226-4b83-9e5d-683db638d337",
} as const;

function referenceId(part: Exclude<Component, { kind: "cpu" }>): ReferenceId {
  switch (part.kind) {
    case "gpu":
      if (part.gpuManufacturer === "AMD") return "gpu-amd";
      if (part.gpuManufacturer === "Intel") return "gpu-intel";
      return "gpu-nvidia";
    case "motherboard":
      if (part.formFactor === "mATX") return "motherboard-matx";
      if (part.formFactor === "Mini-ITX") return "motherboard-itx";
      return "motherboard-desktop";
    case "memory":
      if (/so[ -]?dimm/i.test(part.formFactor ?? ""))
        return part.generation === "DDR5"
          ? "memory-ddr5-sodimm"
          : "memory-sodimm";
      return part.generation === "DDR5" ? "memory-ddr5" : "memory-ddr4";
    case "storage":
      if (part.storageType === "HDD")
        return part.formFactor?.startsWith("2.5")
          ? "hdd-laptop"
          : "hdd-desktop";
      if (part.formFactor?.toLowerCase() === "msata") return "ssd-msata";
      if (part.formFactor?.startsWith("M.2") || part.interface === "NVMe")
        return part.interface === "SATA" ? "ssd-m2-sata" : "ssd-nvme";
      return "ssd-sata";
    case "psu":
      return part.formFactor?.startsWith("SFX") ? "psu-sfx" : "psu-desktop";
    case "case":
      return /mini[ -]itx/i.test(part.formFactor ?? "")
        ? "case-itx"
        : "case-tower";
    case "cooling":
      return part.liquidCooled ? "cooling-liquid" : "cooling-air";
  }
}

export function catalogPhoto(part?: Component): CatalogPhoto | undefined {
  if (part?.source.mode !== "external") return;
  const exact = productImage(part);
  if (exact) return { scope: "exact", asset: exact };
  if (part.kind === "cpu") {
    const example =
      part.socket === "AM4" || part.socket === "AM5"
        ? part.socket
        : part.manufacturer === "AMD"
          ? "AM5"
          : "intel";
    const asset = productImage({ id: examples[example], source: part.source });
    return asset && { scope: "reference", asset };
  }
  return { scope: "reference", asset: referenceImages[referenceId(part)] };
}

const accessoryExamples: Record<
  Exclude<Accessory["kind"], "cable">,
  ReferenceId
> = {
  fan: "fan",
  monitor: "monitor",
  "pen-display": "pen-display",
  adapter: "display-adapter",
  "usb-card": "usb-card",
  "usb-hub": "usb-hub",
};
const cableExamples: Record<string, ReferenceId> = {
  "startech-dp14mm2m": "cable-displayport",
  "startech-hdmm2m": "cable-hdmi",
  "startech-cdp2dp146b": "cable-usbc-video",
};

export function accessoryPhoto(part: Accessory): CatalogPhoto {
  if (part.kind === "fan" && part.sizeMm === 140)
    return { scope: "reference", asset: referenceImages["fan-140"] };
  const id =
    part.kind === "cable"
      ? (cableExamples[part.id] ?? "display-adapter")
      : accessoryExamples[part.kind];
  return { scope: "reference", asset: referenceImages[id] };
}
