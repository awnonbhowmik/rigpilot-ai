import { catalogPhoto, accessoryPhoto } from "./catalog-photos";
import type { Accessory } from "./accessories";
import type { CatalogPhoto } from "./images";
import type { Component } from "@/types/domain";

export type HardwareVisual = {
  photo?: CatalogPhoto;
  figure: { path: string; alt: string; width: 240; height: 132 };
  demonstration: boolean;
};

type Figure = [name: string, alt: string];
const figures: Record<Component["kind"], Figure> = {
  cpu: ["cpu", "processor package"],
  gpu: ["gpu", "graphics card"],
  motherboard: ["motherboard", "desktop motherboard"],
  memory: ["memory", "desktop memory module"],
  storage: ["storage", "internal storage drive"],
  psu: ["psu", "desktop power supply"],
  case: ["case", "tower computer case"],
  cooling: ["cooling", "tower-style CPU air cooler"],
};

function componentFigure(part: Component): Figure {
  switch (part.kind) {
    case "gpu": {
      const fan = /\b(single|dual|triple)[ -]fan\b/i
        .exec(part.name)?.[1]
        ?.toLowerCase();
      return fan ? [`gpu-${fan}`, `${fan}-fan graphics card`] : figures.gpu;
    }
    case "motherboard":
      if (part.formFactor === "mATX")
        return ["board-matx", "microATX motherboard"];
      if (part.formFactor === "Mini-ITX")
        return ["board-itx", "Mini-ITX motherboard"];
      return figures.motherboard;
    case "memory": {
      const small = /so[ -]?dimm/i.test(part.formFactor ?? "");
      const kit = (part.moduleCount ?? 0) > 1;
      return [
        `${small ? "sodimm" : "memory"}${kit ? "-kit" : ""}`,
        `${small ? "SO-DIMM" : "DIMM"} ${kit ? "memory kit" : "memory module"}`,
      ];
    }
    case "storage":
      if (part.storageType === "HDD") return ["hdd", "mechanical hard drive"];
      if (part.formFactor?.toLowerCase() === "msata")
        return ["ssd-msata", "mSATA drive"];
      if (part.formFactor?.startsWith("M.2"))
        return ["ssd-m2", "M.2 solid-state drive"];
      if (part.formFactor?.startsWith("2.5") && part.storageType === "SSD")
        return ["ssd-sata", "2.5-inch solid-state drive"];
      return figures.storage;
    case "psu":
      return part.formFactor?.startsWith("SFX")
        ? ["psu-sfx", "SFX-style power supply"]
        : figures.psu;
    case "case":
      return /mini[ -]itx/i.test(part.formFactor ?? "")
        ? ["case-itx", "Mini-ITX computer case"]
        : figures.case;
    case "cooling":
      return part.liquidCooled
        ? ["cooling-liquid", "liquid CPU cooler with a radiator and pump"]
        : figures.cooling;
    case "cpu":
      return figures.cpu;
  }
}

const accessories: Record<Accessory["kind"], Figure> = {
  fan: ["fan", "case fan"],
  monitor: ["monitor", "desktop monitor"],
  "pen-display": ["pen-display", "pen display and stylus"],
  adapter: ["adapter", "display adapter"],
  "usb-card": ["usb-card", "PCIe USB expansion card"],
  cable: ["cable", "video cable"],
  "usb-hub": ["usb-hub", "USB hub"],
};

function visual(
  [name, alt]: Figure,
  photo?: CatalogPhoto,
  demonstration = false,
): HardwareVisual {
  return {
    photo,
    demonstration,
    figure: {
      path: `/hardware-images/figures/${name}.svg`,
      alt,
      width: 240,
      height: 132,
    },
  };
}

export function resolveHardwareVisual(
  kind: Component["kind"],
  part?: Component,
) {
  return visual(
    part ? componentFigure(part) : figures[kind],
    catalogPhoto(part),
    part?.source.mode === "demonstration",
  );
}

export function resolveAccessoryVisual(part?: Accessory) {
  const figure: Figure =
    part?.id === "startech-cdp2dp146b"
      ? ["cable-usbc", "USB-C video cable"]
      : part
        ? accessories[part.kind]
        : ["accessory", "generic computer accessory"];
  return visual(figure, part && accessoryPhoto(part));
}
