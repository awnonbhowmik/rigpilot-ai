import type { ProductMatch } from "@/schemas/retailer";
import type { Component } from "@/types/domain";

const words = (value: string) =>
  value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const includes = (haystack: string, needle: string) =>
  !!needle && ` ${haystack} `.includes(` ${needle} `);
const identifier = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

export function matchProduct(
  part: Component,
  title: string,
  gtin?: string,
): ProductMatch {
  const name = words(title);
  if (
    /\b(bundle|combo|for parts|parts only|replacement fan|replacement cable|bracket only|box only|empty box)\b/.test(
      name,
    )
  ) {
    return {
      status: "rejected",
      evidence: [
        "Listing describes a bundle, accessory, or incomplete product.",
      ],
    };
  }
  if (
    (part.kind === "cpu" || part.kind === "gpu") &&
    /\b(laptop|notebook|mobile|for desktop pc only as replacement)\b/.test(name)
  ) {
    return {
      status: "rejected",
      evidence: ["Listing describes a mobile or replacement component."],
    };
  }
  const evidence: string[] = [];
  const manufacturer =
    part.manufacturer && includes(name, words(part.manufacturer));
  if (manufacturer) evidence.push("Manufacturer appears in the listing title.");
  const ids = [
    ...new Set(
      [part.model, ...(part.modelNumbers ?? [])].flatMap((item) => item ?? []),
    ),
  ];
  const listingIds = new Set(
    title
      .split(/\s+/)
      .map(identifier)
      .filter((value) => value.length >= 5),
  );
  const matchedId = ids.find(
    (item) =>
      /\d/.test(item) &&
      identifier(item).length >= 5 &&
      (listingIds.has(identifier(item)) || includes(name, words(item))),
  );
  const gtinMatch = gtin && part.gtins?.includes(gtin);
  if (gtin && part.gtins?.length && !gtinMatch)
    return {
      status: "rejected",
      evidence: ["The listed GTIN conflicts with the catalog."],
    };
  if (gtinMatch) evidence.push("The listed GTIN matches the catalog.");
  if (matchedId)
    evidence.push(`Listed model or part number matches ${matchedId}.`);

  const fullName = includes(name, words(part.name));
  const requested = words(part.name);
  const ddr = /\bddr[45]\b/g;
  const seenDdr = [...new Set(name.match(ddr) ?? [])];
  const brandedVariants = [
    "super",
    "ti",
    "xt",
    "xtx",
    "x3d",
    "sff",
    "oc",
    "wifi",
    "boxed",
    "tray",
    "oem",
  ];
  const variantConflict = brandedVariants.some(
    (token) =>
      includes(name, token) &&
      !includes(requested, token) &&
      ((part.kind === "gpu" &&
        ["super", "ti", "xt", "xtx", "sff", "oc"].includes(token)) ||
        (part.kind === "cpu" &&
          ["x3d", "boxed", "tray", "oem"].includes(token)) ||
        (part.kind === "motherboard" && token === "wifi")),
  );
  if (variantConflict)
    return {
      status: "ambiguous",
      evidence: [
        ...evidence,
        "The title names a different or unverified variant.",
      ],
    };
  const badges = (title: string): number[] =>
    Array.from(
      title.matchAll(/\b(\d+(?:\.\d+)?)\s*(gib|gb|tb)\b/g),
      (match) => Number(match[1]) * (match[2] === "tb" ? 1000 : 1),
    );
  const capacities = badges(title.toLowerCase());
  let variantKnown = true;
  if (part.kind === "gpu") {
    const chip = words(part.graphicsProcessor ?? "");
    const chipIdentity = /\b(?:rtx|gtx|rx|arc)\s*(?:[a-z]\s*)?\d{3,5}\b/g;
    const chips = [...new Set(name.match(chipIdentity) ?? [])];
    const requestedChips: string[] = chip.match(chipIdentity) ?? [];
    if (
      chips.length &&
      requestedChips.length &&
      !chips.some((value) => requestedChips.includes(value))
    ) {
      return {
        status: "rejected",
        evidence: ["Graphics processor generation or model differs."],
      };
    }
    if (chip && !includes(name, chip)) variantKnown = false;
    if (
      part.memoryGiB &&
      capacities.length &&
      !capacities.includes(part.memoryGiB)
    ) {
      return {
        status: "rejected",
        evidence: ["Listed VRAM capacity differs."],
      };
    }
    if (part.memoryGiB && !capacities.includes(part.memoryGiB))
      variantKnown = false;
  }
  if (part.kind === "memory" || part.kind === "motherboard") {
    const generation = (
      part.kind === "memory" ? part.generation : part.memoryGeneration
    )?.toLowerCase();
    if (
      part.kind === "motherboard" &&
      generation === "ddr5" &&
      includes(name, "d4")
    )
      return {
        status: "rejected",
        evidence: ["The D4 motherboard suffix identifies a DDR4 variant."],
      };
    if (generation && seenDdr.some((type) => type !== generation)) {
      return {
        status: "rejected",
        evidence: [
          "Memory generation differs or the title advertises multiple generations.",
        ],
      };
    }
    if (
      generation &&
      !seenDdr.includes(generation) &&
      !(
        part.kind === "motherboard" &&
        generation === "ddr4" &&
        includes(name, "d4")
      )
    )
      variantKnown = false;
    if (part.kind === "memory" && part.capacityGiB) {
      const kit = /\b(\d+)\s*[x×]\s*(\d+)\s*(?:gb|gib)\b/i.exec(title);
      if (
        (kit &&
          (Number(kit[1]) * Number(kit[2]) !== part.capacityGiB ||
            (part.moduleCount !== undefined &&
              Number(kit[1]) !== part.moduleCount))) ||
        (!kit && capacities.length && !capacities.includes(part.capacityGiB))
      ) {
        return {
          status: "rejected",
          evidence: ["The listed kit capacity differs from the catalog."],
        };
      }
      if (!kit && !capacities.includes(part.capacityGiB)) variantKnown = false;
    }
  }
  if (part.kind === "storage") {
    if (
      part.capacityGB &&
      capacities.length &&
      !capacities.includes(part.capacityGB)
    )
      return { status: "rejected", evidence: ["Storage capacity differs."] };
    if (part.capacityGB && !capacities.includes(part.capacityGB))
      variantKnown = false;
    const protocols: string[] = name.match(/\b(?:nvme|sata|sas)\b/g) ?? [];
    if (
      part.interface &&
      protocols.some((value) => value !== part.interface?.toLowerCase())
    )
      return { status: "rejected", evidence: ["Storage interface differs."] };
    if (part.interface && !protocols.includes(part.interface.toLowerCase()))
      variantKnown = false;
  }
  if (part.kind === "psu" && part.capacityWatts) {
    const wattages = Array.from(
      name.matchAll(/\b(\d+)\s*w(?:att[s]?)?\b/g),
      (match) => Number(match[1]),
    );
    if (wattages.length && !wattages.includes(part.capacityWatts))
      return {
        status: "rejected",
        evidence: ["Power supply wattage differs."],
      };
    if (!wattages.includes(part.capacityWatts)) variantKnown = false;
  }
  if (part.kind === "cpu") {
    const ultra = /\bultra [3579] (\d{3}[a-z]{0,2})\b/;
    const catalogUltra = requested.match(ultra)?.[1];
    const listingUltra = name.match(ultra)?.[1];
    if (catalogUltra && listingUltra && catalogUltra !== listingUltra)
      return {
        status: "rejected",
        evidence: ["The Core Ultra model or suffix differs."],
      };
    if (catalogUltra && !listingUltra) variantKnown = false;
    const amdModel = /\b\d{4}(?:x3d|xt|x|g|f|u|h|hs|hx)?\b/g;
    const intelModel = /\b(?:i[3579]\s+)?\d{4,5}(?:kf|k|f|t|u|h|hx)?\b/g;
    const modelPattern = requested.includes("ryzen") ? amdModel : intelModel;
    const catalogModel = requested.match(modelPattern)?.at(-1);
    const listingModels = name.match(modelPattern) ?? [];
    if (
      catalogModel &&
      listingModels.length &&
      !listingModels.some((value) =>
        value.endsWith(catalogModel.replace(/^i[3579]\s+/, "")),
      )
    ) {
      return {
        status: "rejected",
        evidence: ["Processor model or suffix differs."],
      };
    }
    if (catalogModel && !listingModels.length) variantKnown = false;
  }

  if (fullName) evidence.push("Full catalog name is present.");
  if (gtinMatch || (matchedId && manufacturer && (variantKnown || fullName)))
    return { status: "exact", evidence };
  if (
    matchedId ||
    (fullName && manufacturer) ||
    (manufacturer &&
      part.kind === "gpu" &&
      variantKnown &&
      part.graphicsProcessor)
  ) {
    return {
      status: "probable",
      evidence: [
        ...evidence,
        "Review the retailer page before assigning this offer.",
      ],
    };
  }
  return {
    status: "ambiguous",
    evidence: [
      ...evidence,
      "No sufficiently specific catalog identifier was found.",
    ],
  };
}
