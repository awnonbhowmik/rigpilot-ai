import type { Component } from "@/types/domain";
import { fold, hardwarePlatform, productFamily } from "./discovery";

// Product line names are matched as written. Capacity and speed alone do not identify a family.
const memoryLines =
  /\b(?:Vengeance RGB PRO(?: SL)?|Vengeance RGB|Vengeance LPX|Vengeance|Dominator Platinum RGB|Dominator Platinum|Dominator Titanium|FURY Beast RGB|FURY Beast|FURY Renegade RGB|FURY Renegade|Ripjaws S5|Ripjaws V|Trident Z5 Neo RGB|Trident Z5 Neo|Trident Z5 RGB|Trident Z5|Trident Z Royal|T-Force Delta RGB|T-Create Expert|XPG Lancer RGB|XPG Lancer|Crucial Pro Overclocking|Crucial Pro)\b/i;
const storageLines =
  /\b(?:990 PRO|980 PRO|970 EVO Plus|870 EVO|870 QVO|SN850X|SN770|SN580|MX500|MX200|BX500|T705|T700|T500|BarraCuda (?:Pro|Compute)|BarraCuda|IronWolf Pro|IronWolf 125|IronWolf|FireCuda (?:Compute|120|530|540)|Exos [A-Z]\d+|Red (?:Pro|Plus|SA500|SN700)|Purple Pro|Purple|Caviar Blue|Blue|SSD230S)\b/i;

export function variantFamily(part: Component) {
  if (part.source.mode !== "external" || !part.manufacturer) return;
  const brand = part.manufacturer;
  const group = (line: string, ...traits: string[]) => ({
    key: [part.kind, fold(brand), fold(line), ...traits.map(fold)].join(":"),
    title: [brand, line].join(" "),
  });
  if (part.kind === "cpu") {
    const platform = hardwarePlatform(part);
    const tier = productFamily(part);
    if (tier && platform && /^(?:core|ryzen)\s/i.test(tier))
      return group(tier, platform);
  }
  if (part.kind === "gpu" && fold(brand) === "msi" && part.graphicsProcessor) {
    const series = part.name.match(
      /\b(?:VENTUS [23]X|GAMING X TRIO|GAMING SLIM|SHADOW 2X)\b/i,
    )?.[0];
    const platform = hardwarePlatform(part);
    if (series && platform === "Desktop") {
      const chip = part.graphicsProcessor.replace(/\s+\d+\s*GB$/i, "");
      return group(`${chip} ${series}`, platform);
    }
  }
  if (part.kind === "psu" && part.capacityWatts && part.formFactor) {
    if (fold(brand) === "corsair" && /\bRM\d{3,4}e \(2025\)/i.test(part.name))
      return group("RMe (2025)", part.formFactor);
    if (
      fold(brand) === "bequiet" &&
      /\bPure Power 12\s+Black\b/i.test(part.name) &&
      part.modularity === "Non-Modular"
    )
      return group("Pure Power 12", part.formFactor, part.modularity);
  }
  if (part.kind === "storage" && part.capacityGB && part.storageType) {
    const line = part.name.match(storageLines)?.[0];
    if (
      line &&
      (line.toLowerCase() !== "blue" || fold(brand) === "westerndigital")
    )
      return group(line, part.storageType);
  }
  if (
    part.kind === "memory" &&
    part.capacityGiB &&
    part.generation &&
    part.formFactor
  ) {
    const line = part.name.match(memoryLines)?.[0];
    if (line) {
      const label = line.startsWith(brand + " ")
        ? line.slice(brand.length + 1)
        : line;
      const family = group(
        label,
        part.generation,
        part.formFactor,
        String(part.ecc),
      );
      return { ...family, title: `${family.title} ${part.generation}` };
    }
  }
}

export function groupVariants(parts: readonly Component[]) {
  const groups = new Map<string, Component[]>();
  for (const part of parts) {
    const key = variantFamily(part)?.key ?? part.id;
    const variants = groups.get(key);
    if (variants) variants.push(part);
    else groups.set(key, [part]);
  }
  return [...groups.values()];
}

export function variantOptionLabel(part: Component) {
  if (part.kind === "cpu")
    return [part.name, part.socket].filter(Boolean).join(" · ");
  const model = part.modelNumbers?.[0] ?? part.model;
  if (part.kind === "storage" && part.capacityGB && model) {
    const capacity =
      part.capacityGB >= 1000
        ? `${part.capacityGB / 1000} TB`
        : `${part.capacityGB} GB`;
    return [capacity, part.formFactor, model].filter(Boolean).join(" · ");
  }
  if (part.kind === "memory" && part.capacityGiB && model)
    return [
      `${part.capacityGiB} GB`,
      part.moduleCount && `${part.moduleCount} modules`,
      part.speedMtps && `${part.speedMtps} MT/s`,
      part.casLatency && `CL${part.casLatency}`,
      model,
    ]
      .filter(Boolean)
      .join(" · ");
  return part.name;
}
