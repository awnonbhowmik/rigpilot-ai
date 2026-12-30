import type { Draft } from "@/features/catalog/model/draft";
import {
  settingsSchema,
  type CompatibilitySettings,
} from "@/features/compatibility/model/context";
import type { BuildRequirements, UserPreferences } from "@/types/domain";
import { buildRequirementsSchema } from "@/schemas/domain";
import { normalizeObjectives, type objectiveWeights } from "@/schemas/planning";
import type { z } from "zod";
import type { Interpretation } from "./deterministic";
import {
  fields,
  fieldKeys,
  providerOutputSchema,
  rowSchema,
  issueMessages,
  type Field,
  type Issue,
  type RequirementRow,
  type RequirementValue,
} from "./requirements";

const wacom = "wacom-one-14-dtc141";
const wacomAdapter = "wacom-ack45719z";
type Options = CompatibilitySettings["options"];
type Planning = NonNullable<BuildRequirements["planning"]>;
type FoundRow = { row: RequirementRow; choices: RequirementRow[] };
export type Review = {
  fields: Partial<Record<Field, FoundRow>>;
  suggestions: RequirementRow[];
  issues: Issue[];
};
const localOnly = (field: Field) => fields[field].localOnly;
const same = (left: RequirementValue, right: RequirementValue) =>
  JSON.stringify(Array.isArray(left) ? left.slice().sort() : left) ===
  JSON.stringify(Array.isArray(right) ? right.slice().sort() : right);
const order = { required: 0, preferred: 1, optional: 2 };

export function reconciledReview(
  result: Interpretation,
  settings: CompatibilitySettings,
  explicit: RequirementRow[],
  model?: z.infer<typeof providerOutputSchema>,
  evidenceText = "",
): Review {
  const incoming = [...explicit, ...result.rows].filter(
    (row) => rowSchema.safeParse(row).success,
  );
  const previous = currentRows(settings);
  const grouped: Review["fields"] = {};
  const issues = result.issues
    .filter(
      ({ code }) =>
        code !== "budget" || !incoming.some(({ field }) => field === "budget"),
    )
    .filter(
      ({ code }) =>
        code !== "workload" ||
        !incoming.some(({ field }) => field === "primary"),
    );
  const suggestions: RequirementRow[] = [];
  function addSuggestion(row: RequirementRow) {
    if (
      !suggestions.some(
        (item) => item.field === row.field && same(item.value, row.value),
      )
    )
      suggestions.push(row);
  }
  for (const field of fieldKeys.options) {
    const list = incoming.filter((row) => row.field === field);
    if (!list.length) continue;
    const old = previous.find((row) => row.field === field);
    const structured = explicit.find((row) => row.field === field);
    const selected = structured ?? old ?? list[0];
    const variants = [
      ...(structured ? [structured] : []),
      ...(old ? [old] : []),
      ...list,
    ].reduce<RequirementRow[]>((unique, row) => {
      if (
        !unique.some(
          (item) =>
            same(item.value, row.value) && item.importance === row.importance,
        )
      )
        unique.push(row);
      return unique;
    }, []);
    const valueConflict = variants.some(
      (item) =>
        !same(item.value, selected.value) ||
        (selected.origin === "confirmed" &&
          item.origin !== "confirmed" &&
          item.importance !== selected.importance),
    );
    const strictest = list
      .slice()
      .sort((a, b) => order[a.importance] - order[b.importance])[0];
    grouped[field] = {
      row: valueConflict || structured || old ? selected : strictest,
      choices: valueConflict ? variants : [],
    };
    if (valueConflict)
      issues.push({
        code: "conflict",
        field,
        message: `Review different values for ${fields[field].name.toLowerCase()}.`,
      });
  }
  if (model) {
    const original = evidenceText.toLowerCase();
    for (const row of [...model.requirements, ...model.assumptions]) {
      if (
        localOnly(row.field) ||
        !original.includes(row.phrase.toLowerCase()) ||
        (row.field === "penDisplays" &&
          !/wacom one\s+14|dtc141/i.test(original))
      )
        continue;
      const initial =
        grouped[row.field]?.row ??
        previous.find((item) => item.field === row.field);
      if (initial) {
        if (!same(initial.value, row.value))
          issues.push({
            code: "conflict",
            field: row.field,
            message: `The model proposed a different ${fields[row.field].name.toLowerCase()}. Your selected value is retained.`,
          });
        continue;
      }
      addSuggestion({
        ...row,
        origin: "ai",
        importance:
          row.importance === "required" ? "preferred" : row.importance,
      });
    }
    for (const code of model.uncertainties) {
      if (issues.some((item) => item.code === code)) continue;
      if (
        (code === "budget" &&
          (grouped.budget ||
            previous.some(({ field }) => field === "budget"))) ||
        (code === "workload" &&
          (grouped.primary ||
            previous.some(({ field }) => field === "primary"))) ||
        (code === "peripheral" &&
          (grouped.penDisplays ||
            previous.some(({ field }) => field === "penDisplays"))) ||
        (code === "operating-system" &&
          (grouped.family ||
            previous.some(({ field }) => field === "family"))) ||
        (code === "display-mode" &&
          grouped.monitors &&
          grouped.resolution &&
          grouped.refresh) ||
        (code === "delivery" &&
          grouped.free &&
          grouped.free.choices.length === 0)
      )
        continue;
      issues.push({ code, message: issueMessages[code] });
    }
  }
  if (!grouped.budget && !previous.some(({ field }) => field === "budget"))
    issues.push({ code: "budget", message: issueMessages.budget });
  return {
    fields: grouped,
    suggestions,
    issues: [...new Map(issues.map((item) => [item.message, item])).values()],
  };
}

export function currentRows(settings: CompatibilitySettings) {
  const { requirements: r, options: o } = settings;
  const p = r?.planning;
  const preferences = r?.preferences;
  const rows: RequirementRow[] = [];
  function save(
    field: Field,
    value: RequirementValue | undefined,
    importance = p?.priorities?.[field] ?? "required",
  ) {
    if (value === undefined || !Object.hasOwn(fields, field)) return;
    const result = rowSchema.safeParse({
      field,
      value,
      importance,
      origin: "confirmed",
    });
    if (result.success) rows.push(result.data);
  }
  save("budget", r?.budgetCents);
  save("budgetFloor", p?.budgetFloorCents);
  save("spending", p?.spendingTargetCents);
  save("flexibility", p?.budgetFlexibilityCents);
  save("exclusive", p?.budgetCeilingExclusive);
  save("tax", p?.includesTax);
  save("shippingBudget", p?.includesShipping);
  save("primary", r?.workload);
  save("secondary", r?.secondaryWorkloads);
  save("family", o.os?.family ?? r?.operatingSystem);
  save("distribution", o.os?.distribution);
  save("osVersion", o.os?.version);
  save("kernel", o.os?.kernel);
  save("driver", o.os?.driver);
  save("ram", o.ramGiB?.value ?? r?.minimums?.ramGiB, o.ramGiB?.importance);
  save(
    "storage",
    o.storageGB?.value ?? r?.minimums?.storageGB,
    o.storageGB?.importance,
  );
  save("vram", o.vramGiB?.value, o.vramGiB?.importance);
  save(
    "cores",
    o.minCpuCores?.value ?? p?.minCpuCores,
    o.minCpuCores?.importance,
  );
  save("cuda", o.cuda ? true : r?.minimums?.cuda, o.cuda?.importance);
  save("cpuVendor", p?.cpuVendor);
  save("platform", p?.cpuPlatform);
  save("gpuVendor", p?.gpuVendor);
  save("acceleration", p?.gpuAcceleration);
  save("ddr", p?.ddr);
  save("storageInterface", p?.storageInterface);
  save(
    "monitors",
    o.displays?.length
      ? o.displays.reduce((n, item) => n + item.quantity, 0)
      : r?.minimums?.monitors,
    o.displays?.[0]?.importance,
  );
  const knownDisplay = o.displays?.length === 1 ? o.displays[0] : undefined;
  save("connection", knownDisplay?.connections?.[0], knownDisplay?.importance);
  save(
    "resolution",
    knownDisplay?.mode &&
      `${knownDisplay.mode.width}×${knownDisplay.mode.height}`,
    knownDisplay?.importance,
  );
  save("refresh", knownDisplay?.mode?.hz, knownDisplay?.importance);
  const pen = o.peripherals?.find(({ deviceId }) => deviceId === wacom);
  save("penDisplays", pen?.quantity, pen?.importance);
  save(
    "converter",
    o.adapters?.find(({ id }) => id === wacomAdapter) ? true : undefined,
  );
  save(
    "case",
    o.caseFormFactor?.value ?? p?.caseFormFactor,
    o.caseFormFactor?.importance,
  );
  save("smaller", o.caseFormFactor?.orSmaller ?? p?.caseOrSmaller);
  save(
    "volume",
    o.maxCaseVolumeLitres?.value,
    o.maxCaseVolumeLitres?.importance,
  );
  save(
    "width",
    o.maxCaseDimensionsMm?.width?.value,
    o.maxCaseDimensionsMm?.width?.importance,
  );
  save(
    "height",
    o.maxCaseDimensionsMm?.height?.value,
    o.maxCaseDimensionsMm?.height?.importance,
  );
  save(
    "depth",
    o.maxCaseDimensionsMm?.depth?.value,
    o.maxCaseDimensionsMm?.depth?.importance,
  );
  save("watts", o.maxEstimatedWatts?.value, o.maxEstimatedWatts?.importance);
  save("usb", o.minUsbDataPorts?.value, o.minUsbDataPorts?.importance);
  save(
    "network",
    o.networking?.map(({ kind }) => kind),
  );
  save("allow", preferences?.allowedRetailers);
  save("exclude", preferences?.excludedRetailers);
  save("condition", preferences?.conditions);
  save("free", preferences?.requireFreeHomeDelivery);
  save("ship", preferences?.maxShippingCents);
  save("marketplace", preferences?.allowMarketplace);
  save("zip", preferences?.deliveryZip);
  save("memberships", preferences?.memberships);
  save("timing", p?.timing);
  save("cooling", p?.cooling);
  save("owned", p?.ownedComponentIds);
  for (const item of p?.provenance ?? []) {
    if (
      rows.some(({ field }) => field === item.key) ||
      item.value === undefined
    )
      continue;
    save(item.key as Field, item.value, item.importance);
  }
  return rows;
}

type Confirmed =
  | { settings: CompatibilitySettings; error?: never }
  | { settings?: never; error: string };
export function confirmBrief(input: {
  rows: RequirementRow[];
  previous: CompatibilitySettings;
  draft: Draft;
  preferences: UserPreferences;
  notes: string;
  weights: z.infer<typeof objectiveWeights>;
}): Confirmed {
  const given = new Map<Field, RequirementRow>();
  for (const row of input.rows) {
    const parsed = rowSchema.safeParse(row);
    if (!parsed.success || given.has(row.field))
      return {
        error:
          "Review duplicate or invalid requirements before applying the brief.",
      };
    given.set(row.field, parsed.data);
  }
  const { previous } = input;
  const before = previous.requirements;
  const p = before?.planning;
  const options: Options = { ...previous.options };
  function get<K extends Field>(
    key: K,
  ): z.infer<(typeof fields)[K]["schema"]> | undefined {
    return given.get(key)?.value as
      z.infer<(typeof fields)[K]["schema"]> | undefined;
  }
  function priority(key: Field) {
    return given.get(key)?.importance ?? "required";
  }
  function required<K extends Field>(key: K) {
    return priority(key) === "required" ? get(key) : undefined;
  }
  type NumericField =
    | "ram"
    | "storage"
    | "vram"
    | "cores"
    | "volume"
    | "watts"
    | "usb"
    | "width"
    | "height"
    | "depth";
  function target(key: NumericField) {
    const value = get(key);
    return value === undefined
      ? undefined
      : { value, importance: priority(key) };
  }
  const budget = required("budget") ?? before?.budgetCents;
  const workload = get("primary") ?? before?.workload;
  if (!budget || !workload)
    return {
      error:
        "Set a maximum budget and choose a primary workload before applying the brief.",
    };
  const budgetFloor = get("budgetFloor") ?? p?.budgetFloorCents;
  const spending =
    get("spending") ??
    (priority("budget") !== "required" ? get("budget") : undefined) ??
    p?.spendingTargetCents;
  const strict = get("exclusive") ?? p?.budgetCeilingExclusive;
  if (
    (budgetFloor !== undefined &&
      (budgetFloor > budget || (strict && budgetFloor === budget))) ||
    (spending !== undefined &&
      (spending > budget || (strict && spending === budget)))
  )
    return {
      error:
        "The spending target and lower bound must fit within the selected budget ceiling.",
    };
  const previousPrefs = before?.preferences ?? input.preferences;
  const allowed = required("allow") ?? previousPrefs.allowedRetailers;
  const excluded = [
    ...new Set([
      ...(required("exclude") ?? previousPrefs.excludedRetailers),
      ...input.preferences.excludedRetailers,
    ]),
  ];
  const allowedSet = new Set(input.preferences.allowedRetailers);
  const eligible = allowed.filter(
    (id) => allowedSet.has(id) && !excluded.includes(id),
  );
  if (!eligible.length)
    return {
      error:
        "Choose at least one retailer allowed by the existing retailer settings and this brief.",
    };
  const free = required("free") ?? previousPrefs.requireFreeHomeDelivery;
  const availableConditions = new Set(input.preferences.conditions);
  const acceptedConditions = (
    get("condition") ?? previousPrefs.conditions
  ).filter((value) => availableConditions.has(value));
  // An explicitly reviewed condition can describe a future offer search without changing the retailer settings.
  const conditions =
    required("condition") ??
    (acceptedConditions.length ? acceptedConditions : previousPrefs.conditions);
  const prefs = {
    ...previousPrefs,
    allowedRetailers: eligible,
    excludedRetailers: excluded,
    conditions,
    requireFreeHomeDelivery: free,
    maxShippingCents: free
      ? 0
      : (required("ship") ?? previousPrefs.maxShippingCents),
    deliveryZip: get("zip") ?? previousPrefs.deliveryZip,
    allowMarketplace: required("marketplace") ?? previousPrefs.allowMarketplace,
    memberships: get("memberships") ?? previousPrefs.memberships,
  };
  const family =
    required("family") ??
    options.os?.family ??
    before?.operatingSystem ??
    "either";
  const distribution =
    required("family") === undefined && given.has("family")
      ? undefined
      : (required("otherDistribution") ?? required("distribution"));
  if (distribution && family !== "linux")
    return {
      error: "A Linux distribution requires Linux as the operating system.",
    };
  if (
    required("family") !== undefined ||
    distribution ||
    required("osVersion") ||
    required("kernel") ||
    required("driver")
  ) {
    const keepOs =
      options.os?.family === family &&
      (!distribution || distribution === options.os?.distribution);
    options.os = {
      ...(keepOs ? options.os : {}),
      family,
      distribution:
        family === "linux"
          ? (distribution ?? (keepOs ? options.os?.distribution : undefined))
          : undefined,
      version:
        required("osVersion") ?? (keepOs ? options.os?.version : undefined),
      kernel: required("kernel") ?? (keepOs ? options.os?.kernel : undefined),
      driver: required("driver") ?? (keepOs ? options.os?.driver : undefined),
    };
  }
  const minimums = { ...before?.minimums };
  if (target("ram")) {
    options.ramGiB = target("ram");
    delete minimums.ramGiB;
  }
  if (target("storage")) {
    options.storageGB = target("storage");
    delete minimums.storageGB;
  }
  options.vramGiB = target("vram") ?? options.vramGiB;
  options.minCpuCores = target("cores") ?? options.minCpuCores;
  options.maxCaseVolumeLitres = target("volume") ?? options.maxCaseVolumeLitres;
  options.maxEstimatedWatts = target("watts") ?? options.maxEstimatedWatts;
  options.minUsbDataPorts = target("usb") ?? options.minUsbDataPorts;
  if (["width", "height", "depth"].some((key) => given.has(key as Field))) {
    options.maxCaseDimensionsMm = {
      width: target("width") ?? options.maxCaseDimensionsMm?.width,
      height: target("height") ?? options.maxCaseDimensionsMm?.height,
      depth: target("depth") ?? options.maxCaseDimensionsMm?.depth,
    };
  }
  const chassis = get("case") ?? options.caseFormFactor?.value;
  if (chassis && (given.has("case") || given.has("smaller")))
    options.caseFormFactor = {
      value: chassis,
      orSmaller: get("smaller") ?? options.caseFormFactor?.orSmaller ?? false,
      importance:
        given.get("case")?.importance ??
        options.caseFormFactor?.importance ??
        "preferred",
    };
  const cuda = get("cuda");
  if (cuda !== undefined) {
    options.cuda = cuda
      ? { ...options.cuda, importance: priority("cuda") }
      : undefined;
    delete minimums.cuda;
  }
  const displayQuantity = get("monitors");
  const connection = get("connection");
  const resolution = get("resolution");
  const hz = get("refresh");
  if (displayQuantity !== undefined || connection || resolution || hz) {
    const selected = options.displays ?? [];
    const n =
      displayQuantity ??
      (selected.length
        ? selected.reduce((sum, item) => sum + item.quantity, 0)
        : minimums.monitors);
    if (!n)
      return {
        error: "Enter the number of regular monitors for this display mode.",
      };
    if (
      !selected.length ||
      n !== selected.reduce((sum, item) => sum + item.quantity, 0) ||
      connection ||
      resolution ||
      hz ||
      (given.has("monitors") &&
        selected.some((item) => item.importance !== priority("monitors")))
    ) {
      const existing = selected.length === 1 ? selected[0] : undefined;
      const mode = resolution
        ? resolution.split("×").map(Number)
        : existing?.mode
          ? [existing.mode.width, existing.mode.height]
          : undefined;
      const refresh = hz ?? existing?.mode?.hz;
      if ((mode && !refresh) || (refresh && !mode))
        return { error: "Enter both the display resolution and refresh rate." };
      if (selected.length > 1)
        return {
          error:
            "This build has separate display groups. Review or clear them in the Compatibility Checker before replacing them with one group.",
        };
      options.displays = [
        {
          name: "General monitors",
          quantity: n,
          mode:
            mode && refresh
              ? { width: mode[0], height: mode[1], hz: refresh }
              : undefined,
          connections: connection ? [connection] : existing?.connections,
          importance: given.has("monitors")
            ? priority("monitors")
            : (existing?.importance ?? "required"),
        },
      ];
    }
    delete minimums.monitors;
  }
  const pen = get("penDisplays");
  if (pen !== undefined)
    options.peripherals = [
      ...(options.peripherals ?? []).filter((item) => item.deviceId !== wacom),
      { deviceId: wacom, quantity: pen, importance: priority("penDisplays") },
    ];
  if (given.has("converter"))
    options.adapters = [
      ...(options.adapters ?? []).filter((item) => item.id !== wacomAdapter),
      ...(get("converter") ? [{ id: wacomAdapter, quantity: 1 }] : []),
    ];
  const count = get("expansion");
  if (count)
    options.expansion = [
      ...(options.expansion ?? []).filter(
        (item) => item.name !== "Additional PCIe x1 capacity",
      ),
      {
        name: "Additional PCIe x1 capacity",
        quantity: count,
        lanes: 1,
        importance: priority("expansion"),
      },
    ];
  const networks = get("network");
  if (networks?.length)
    options.networking = [
      ...(options.networking ?? []).filter(
        (item) => !networks.some((kind) => kind === item.kind),
      ),
      ...networks.map((kind) => ({ kind, importance: priority("network") })),
    ];
  const weightInput = Object.keys(input.weights).length
    ? input.weights
    : Object.fromEntries((get("objective") ?? []).map((key) => [key, 1]));
  const weights = Object.keys(weightInput).length
    ? normalizeObjectives(weightInput)
    : p?.objectives;
  const planning: Planning = {
    ...p,
    budgetFloorCents: budgetFloor,
    spendingTargetCents: spending,
    budgetCeilingExclusive: strict,
    budgetFlexibilityCents: get("flexibility") ?? p?.budgetFlexibilityCents,
    includesTax: get("tax") ?? p?.includesTax,
    includesShipping: get("shippingBudget") ?? p?.includesShipping,
    minCpuCores: get("cores") ?? p?.minCpuCores,
    ownedComponentIds: [
      ...new Set([...(p?.ownedComponentIds ?? []), ...(get("owned") ?? [])]),
    ].slice(0, 30),
    cpuVendor: get("cpuVendor") ?? p?.cpuVendor,
    cpuPlatform: get("platform") ?? p?.cpuPlatform,
    ddr: get("ddr") ?? p?.ddr,
    storageInterface: get("storageInterface") ?? p?.storageInterface,
    gpuVendor: get("gpuVendor") ?? p?.gpuVendor,
    gpuAcceleration: get("acceleration") ?? p?.gpuAcceleration,
    caseFormFactor: chassis,
    caseOrSmaller: options.caseFormFactor?.orSmaller,
    maxCaseDimensionsMm: {
      width: options.maxCaseDimensionsMm?.width?.value,
      height: options.maxCaseDimensionsMm?.height?.value,
      depth: options.maxCaseDimensionsMm?.depth?.value,
    },
    usbDataPorts: options.minUsbDataPorts?.value,
    cooling: get("cooling") ?? p?.cooling,
    timing: get("timing") ?? p?.timing,
    objectives: weights,
    priorities: {
      ...p?.priorities,
      ...Object.fromEntries(
        input.rows.map((row) => [row.field, row.importance]),
      ),
    },
    provenance: [
      ...(p?.provenance ?? []).filter(({ key }) => !given.has(key as Field)),
      ...input.rows.map(({ field, origin, phrase, value, importance }) => ({
        key: field,
        confirmed: true as const,
        origin,
        phrase,
        value,
        importance,
      })),
    ].slice(-70),
  };
  const parsed = buildRequirementsSchema.safeParse({
    budgetCents: budget,
    workload,
    operatingSystem: family,
    secondaryWorkloads: [
      ...new Set(get("secondary") ?? before?.secondaryWorkloads ?? []),
    ].filter((value) => value !== workload),
    minimums,
    planning,
    preferences: prefs,
    notes: input.notes,
    lockedComponentIds: [
      ...new Set([
        ...(before?.lockedComponentIds ?? []),
        ...input.draft
          .filter(({ locked }) => locked)
          .map(({ part }) => part.id),
      ]),
    ],
  });
  if (!parsed.success)
    return {
      error:
        "The confirmed brief contains an invalid requirement. Review the edited values.",
    };
  const confirmed = settingsSchema.safeParse({
    ...previous,
    options,
    requirements: parsed.data,
  });
  return confirmed.success
    ? { settings: confirmed.data }
    : {
        error:
          "The combined compatibility requirements exceed a supported limit.",
      };
}
