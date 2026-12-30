import { allocate } from "../allocation";
import { plannedAccessories } from "@/lib/hardware/accessories";
import type { Facts } from "../evidence";
import {
  fail,
  group,
  na,
  orderedVersion,
  pass,
  summarize,
  unknown,
  type Evaluation,
} from "../rule";
import { deviceOS, operatingSystem, supportFor } from "./software";

const rule = group("displays");
type Output = NonNullable<Facts["outputs"]>[number];
type Peripheral = NonNullable<Facts["peripheral"]>;
type Path = Peripheral["modes"][number];
type Mode = Peripheral["screen"];
type Demand = { name: string; paths: Path[]; screen?: Mode };
const exactMode = (modes: Output["modes"], screen: Mode) =>
  !screen
    ? true
    : modes?.some(
        ({ width, height, hz }) =>
          width === screen.width && height === screen.height && hz >= screen.hz,
      );

function displayTopology(e: Evaluation, includePreferences = false) {
  const { input, part, field } = e;
  const wanted = (input.options.displays ?? []).filter(
    ({ importance }) => includePreferences || importance === "required",
  );
  const peripherals = (input.options.peripherals ?? []).filter(
    ({ importance }) => includePreferences || importance === "required",
  );
  const hardware = plannedAccessories(input.options);
  for (const { part: accessory, quantity } of hardware) {
    if (accessory.kind !== "pen-display") continue;
    const prior = peripherals.findIndex(
      ({ deviceId }) => deviceId === accessory.id,
    );
    if (prior < 0)
      peripherals.push({
        deviceId: accessory.id,
        quantity,
        importance: "required",
      });
    else if (peripherals[prior].quantity < quantity)
      peripherals[prior] = { ...peripherals[prior], quantity };
  }
  const regularCount = input.requirements?.minimums?.monitors ?? 0;
  const monitors = hardware.flatMap(({ part: accessory, quantity }) => {
    if (accessory.kind !== "monitor") return [];
    const monitor = field(accessory.id, "peripheral");
    if (!monitor?.display) return [];
    return Array.from({ length: quantity }, (_, i) => ({
      name: `${accessory.name} #${i + 1}`,
      screen: monitor.screen,
      paths: monitor.modes,
    }));
  });
  let namedMonitors = monitors.length;
  const regular: Demand[] = wanted.flatMap(
    ({ name, quantity, connections, mode }) => {
      if ((!name || name === "General monitors") && !mode && !connections) {
        const covered = Math.min(namedMonitors, quantity);
        namedMonitors -= covered;
        quantity -= covered;
      }
      return Array.from({ length: quantity }, (_, i) => ({
        name: `${name ?? "Monitor"} #${i + 1}`,
        screen: mode,
        paths: (connections ?? [undefined]).map((connection) => ({
          connection,
          usbData: "none",
          externalPower: false,
        })),
      }));
    },
  );
  regular.push(...monitors);
  const os = operatingSystem(input);
  const pDevices = peripherals.map((item) => ({
    item,
    device: field(item.deviceId, "peripheral"),
  }));
  if (pDevices.some(({ device }) => !device))
    return unknown("the exact peripheral model and supported connection paths");
  const displayCount =
    Math.max(regular.length, regularCount) +
    pDevices.reduce(
      (sum, { item, device }) => sum + (device?.display ? item.quantity : 0),
      0,
    );
  if (displayCount > 32)
    return unknown("a display request within the 32-device evaluation limit");
  for (let i = regular.length; i < regularCount; i++)
    regular.push({
      name: `Monitor #${i + 1}`,
      paths: [{ usbData: "none", externalPower: false }],
    });
  const screenDevices = pDevices
    .filter(({ device }) => device?.display)
    .flatMap(({ item, device }) =>
      Array.from({ length: item.quantity }, (_, i) => ({
        name: `${device!.name} #${i + 1}`,
        paths: device!.modes.map((path) =>
          path.usbData === "same-port" && !path.externalPower
            ? {
                ...path,
                watts:
                  path.watts ?? field(item.deviceId, "peripheralBusPowerWatts"),
              }
            : path,
        ),
        screen: device!.screen ?? field(item.deviceId, "peripheralScreen"),
      })),
    );
  const demands = [...regular, ...screenDevices];
  if (!demands.length)
    return na("No simultaneous display requirement was specified.");
  const board = part("motherboard");
  const gpu = part("gpu");
  const cpu = part("cpu");
  const gpuPorts = field(gpu, "outputs");
  const gpuMax = field(gpu, "activeDisplays") ?? gpu?.maxDisplays;
  const boardPorts =
    cpu?.integratedGraphics === true
      ? (field(board, "outputs", cpu) ?? field(board, "outputs"))
      : undefined;
  const boardMax =
    cpu?.integratedGraphics === true
      ? field(board, "activeDisplays", cpu)
      : undefined;
  const hybrid = cpu && field(board, "hybridDisplays", cpu);
  const osKey = os.distribution ?? os.family;
  const hybridOs = gpu && supportFor(gpu.name, field(gpu, "osSupport"), os);
  const integratedController = field(cpu, "controllers")?.find(
    ({ kind }) => kind === "integrated-graphics",
  );
  const integratedOs =
    integratedController &&
    supportFor(
      integratedController.model,
      field(integratedController.model, "osSupport"),
      deviceOS(os, integratedController.model),
    );
  const hybridReady =
    !!hybrid &&
    hybrid.operatingSystems.some(
      (value) => value.toLowerCase() === osKey.toLowerCase(),
    ) &&
    hybridOs &&
    hybridOs.status === "verified" &&
    integratedOs?.status === "verified" &&
    (!hybrid.minBios ||
      (!!input.options.bios &&
        orderedVersion(input.options.bios, hybrid.minBios, hybrid.biosOrder) ===
          true));
  const boardAllowed = !gpu || hybridReady;
  const priorSpecs = {
    simultaneous: demands.length,
    discreteLimit: gpuMax ?? "Unknown",
    integratedLimit: boardMax ?? "Unknown",
  };
  if (gpu && !boardAllowed && gpuMax !== undefined && demands.length > gpuMax) {
    if (cpu?.integratedGraphics !== false)
      return unknown(
        "a documented independent display path and hybrid firmware/OS support",
        "The discrete GPU cannot drive the requested number of simultaneous displays on its own.",
        priorSpecs,
      );
    return fail(
      "The required simultaneous displays exceed the discrete GPU limit and the CPU has no integrated graphics.",
      priorSpecs,
    );
  }
  const paths = [
    ...(gpuPorts ?? []).map((output) => ({ output, source: "discrete" })),
    ...(boardAllowed ? (boardPorts ?? []) : []).map((output) => ({
      output,
      source: "integrated",
    })),
  ];
  const osUsb = field(board, "usbDataPorts");
  const selectedAdapters = new Map(
    (input.options.adapters ?? []).map((item) => [item.id, item]),
  );
  for (const { part: accessory, quantity } of hardware)
    if (accessory.kind === "adapter")
      selectedAdapters.set(accessory.id, { id: accessory.id, quantity });
  const adapterEvidence = [...selectedAdapters.values()].flatMap((item) => {
    const adapter = field(item.id, "adapter");
    return adapter ? [{ ...item, adapter }] : [];
  });
  const result = allocate(
    demands.map((demand) => ({
      id: demand.name,
      choices: paths.flatMap(({ output, source }) =>
        demand.paths.flatMap((path) => {
          const conversions = [
            ...(!path.connection || output.connection === path.connection
              ? [{ id: undefined, adapter: undefined }]
              : []),
            ...adapterEvidence.filter(
              ({ adapter }) =>
                adapter.from === output.connection &&
                adapter.to === path.connection,
            ),
          ];
          return conversions.flatMap(({ id, adapter }) => {
            if (path.accessory && id !== path.accessory) return [];
            const data = adapter ? adapter.usbData : output.usbData;
            const watts = adapter ? adapter.watts : output.watts;
            if (
              (path.usbData === "same-port" && data === false) ||
              (path.watts !== undefined &&
                watts !== undefined &&
                watts < path.watts)
            )
              return [];
            const mode = exactMode(
              adapter ? adapter.modes : output.modes,
              demand.screen,
            );
            const sourceMode = adapter
              ? exactMode(output.modes, demand.screen)
              : true;
            // Missing mode combinations are unresolved unless the source explicitly limits the mode below the request.
            const conditional =
              !mode ||
              !sourceMode ||
              (path.usbData === "same-port" && data === undefined) ||
              (path.usbData === "separate" && osUsb === undefined) ||
              (path.watts !== undefined && watts === undefined) ||
              (path.usbData === "same-port" &&
                !path.externalPower &&
                path.watts === undefined) ||
              (source === "discrete" ? gpuMax : boardMax) === undefined ||
              !!output.shareGroup;
            const groups = [
              source,
              ...(path.usbData === "separate" ? ["usb-data"] : []),
              ...(id ? [`adapter:${id}`] : []),
            ];
            return [
              {
                value: {
                  id: `${source}:${output.id}`,
                  groups,
                  shareGroup: output.shareGroup
                    ? `${source}:${output.shareGroup}`
                    : undefined,
                  via: id,
                  externalPower: path.externalPower,
                },
                conditional,
              },
            ];
          });
        }),
      ),
    })),
    [
      ...[
        ["discrete", gpuMax],
        ["integrated", boardMax],
        ["usb-data", osUsb],
      ].flatMap(([id, limit]) =>
        typeof limit === "number" ? [{ id: String(id), limit }] : [],
      ),
      ...adapterEvidence.map(({ id, quantity }) => ({
        id: `adapter:${id}`,
        limit: quantity,
      })),
      ...[
        ...new Set(
          paths.flatMap(({ source, output }) =>
            output.shareGroup ? [`${source}:${output.shareGroup}`] : [],
          ),
        ),
      ].map((id) => ({ id, limit: 1 })),
    ],
  );
  const spec = {
    ...priorSpecs,
    physicalPorts: paths.length,
    routes: result.slots.join("; ") || "Unresolved",
  };
  if (result.status === "assigned") {
    const driver = summarize(
      pDevices.flatMap(({ item, device }) =>
        device?.display
          ? [
              supportFor(
                device.name,
                field(item.deviceId, "osSupport"),
                deviceOS(os, item.deviceId),
              ),
            ]
          : [],
      ),
      na("No display peripheral driver is required."),
    );
    if (
      driver.status === "incompatible" ||
      driver.status === "insufficient-information"
    )
      return { ...driver, specs: spec };
    if (screenDevices.length)
      return pass(
        "Every screen has a documented route. The selected path may require the specified converter, USB data and external power.",
        spec,
      );
    return pass(
      "Each display has a distinct documented physical output within the active-display limit.",
      spec,
    );
  }
  if (
    result.status === "impossible" &&
    (gpu ? !!gpuPorts : !!boardPorts) &&
    (!boardAllowed || !gpu || !!boardPorts)
  )
    return screenDevices.some((device) =>
      device.paths.some(
        (path) => path.accessory && !selectedAdapters.has(path.accessory),
      ),
    )
      ? fail(
          "The selected hardware has no matching pen display route. Review the exact converter and its USB data and power requirements.",
          spec,
        )
      : fail(
          "No assignment satisfies the documented outputs, active-display limits and peripheral connection paths.",
          spec,
        );
  return unknown(
    "display modes, active-source limits, documented adapters or USB data and power",
    "The requested displays lack a fully evidenced simultaneous connection layout.",
    spec,
  );
}

export const displayRules = [
  rule(
    "display-topology",
    "Simultaneous display topology",
    "Check each display mode, separate physical outputs, driver support, and any documented adapters or hybrid paths.",
    (e) => displayTopology(e),
  ),
  rule(
    "display-preferences",
    "Preferred displays and pen displays",
    "Check whether additional displays can be connected alongside the required ones.",
    (e) =>
      e.input.options.displays?.some(
        ({ importance }) => importance !== "required",
      ) ||
      e.input.options.peripherals?.some(
        ({ importance }) => importance !== "required",
      )
        ? displayTopology(e, true)
        : na("No additional displays were requested."),
    "preferred",
  ),
  rule(
    "peripheral-data",
    "Peripheral USB data and power",
    "Identify the exact peripheral and confirm its data ports, cables, power requirements and OS support.",
    ({ input, field, part }) => {
      const devices = (input.options.peripherals ?? []).filter(
        (item) => item.importance === "required",
      );
      if (!devices.length) return na("No peripheral needs to be connected.");
      const os = operatingSystem(input);
      const board = part("motherboard");
      const capacity = field(board, "usbDataPorts");
      let requiredPorts = 0;
      let conditional = false;
      const results = devices.map(({ deviceId, quantity }) => {
        const device = field(deviceId, "peripheral");
        if (!device)
          return unknown(
            "peripheral data, video and power evidence for the exact model",
          );
        if (device.display)
          return na(
            "The display rule checks pen display transport, data, and power.",
          );
        const paths = device.modes.filter(
          (mode) => !mode.connection && mode.usbData !== "same-port",
        );
        if (!paths.length)
          return unknown(`a validated connection path for ${device.name}`);
        if (paths.every(({ usbData }) => usbData === "separate"))
          requiredPorts += quantity;
        if (
          paths.every(
            ({ externalPower, watts }) => externalPower || watts !== undefined,
          )
        )
          conditional = true;
        return supportFor(
          device.name,
          field(deviceId, "osSupport"),
          deviceOS(os, deviceId),
        );
      });
      if (capacity !== undefined && capacity < requiredPorts)
        return fail(
          "The peripheral USB data demand exceeds the documented host ports.",
        );
      if (requiredPorts && capacity === undefined)
        results.push(unknown("documented host USB data port count"));
      if (conditional)
        results.push(
          unknown("an evidenced power route for the selected peripheral"),
        );
      return summarize(
        results,
        pass("The requested peripheral connections are documented."),
      );
    },
  ),
];
