import {
  compare,
  fail,
  group,
  na,
  numericVersion,
  pass,
  summarize,
  unknown,
  warn,
  type Evaluation,
  type Verdict,
} from "../rule";
import type { Facts } from "../evidence";
import type { ValidatedContext } from "../context";

const rule = group("os");
export function operatingSystem(input: ValidatedContext) {
  return (
    input.options.os ?? {
      family: input.requirements?.operatingSystem ?? "either",
    }
  );
}

export function supportFor(
  name: string,
  records: Facts["osSupport"],
  os: ReturnType<typeof operatingSystem>,
): Verdict {
  if (os.family === "either")
    return na("No specific operating system was requested.");
  const available = records?.filter(
    (item) =>
      item.family === os.family &&
      (!item.distribution ||
        item.distribution.toLowerCase() === os.distribution?.toLowerCase()) &&
      (!item.versions || item.versions.includes(os.version ?? "")),
  );
  if (!available?.length)
    return unknown(
      `${name} support for the requested operating system and version`,
    );
  const specificity = (item: NonNullable<Facts["osSupport"]>[number]) =>
    Number(!!item.distribution) + Number(!!item.versions);
  const order = Math.max(...available.map(specificity));
  const matches = available.filter((item) => specificity(item) === order);
  if (new Set(matches.map((item) => JSON.stringify(item))).size !== 1)
    return unknown(
      `reconcile conflicting ${name} operating system support records`,
    );
  const support = matches[0];
  const detail = support.limits ? ` ${support.limits}` : "";
  if (support.state === "unsupported")
    return fail(
      `${name} is documented as unsupported for the requested operating system.${detail}`,
    );
  const checks = (
    [
      ["kernel", support.minKernel, os.kernel],
      ["driver", support.minDriver, os.driver],
    ] as const
  ).flatMap(([key, target, actual]) => {
    if (!target) return [];
    const state = actual ? numericVersion(actual, target) : undefined;
    return [
      state === undefined
        ? unknown(`${name} installed ${key} version (minimum ${target})`)
        : state
          ? pass(`${name} meets the minimum ${key} version ${target}.`)
          : fail(`${name} needs ${key} ${target} or later.`),
    ];
  });
  if (support.state === "driver" && !os.driver && !support.minDriver)
    checks.push(unknown(`installed driver for ${name}`));
  if (
    support.state === "firmware" &&
    (!support.firmware || os.firmware !== support.firmware)
  )
    checks.push(unknown(`installed firmware for ${name}`));
  if (checks.some(({ status }) => status !== "verified"))
    return summarize(checks, unknown(`${name} driver or firmware`));
  return detail
    ? warn(`${name} has documented operating system limitations.${detail}`)
    : pass(`${name} has documented ${support.state} support.`);
}

export function deviceOS(os: ReturnType<typeof operatingSystem>, name: string) {
  const key = Object.hasOwn(os.deviceDrivers ?? {}, name)
    ? os.deviceDrivers?.[name]
    : undefined;
  const firmware = Object.hasOwn(os.deviceFirmware ?? {}, name)
    ? os.deviceFirmware?.[name]
    : undefined;
  return { ...os, driver: key, firmware };
}

export const softwareRules = [
  rule(
    "os-architecture",
    "Operating system and CPU architecture",
    "Choose an OS image for the selected processor architecture and verify any platform prerequisites.",
    ({ part, field, input }) => {
      const os = operatingSystem(input);
      if (os.family === "either" && !os.architecture)
        return na("No OS or image architecture is required.");
      const cpu = part("cpu");
      const architecture = field(cpu, "cpuArchitecture");
      const expected = os.architecture;
      const specs = {
        cpu: architecture ?? "Unknown",
        target: expected ?? "Unspecified",
      };
      if (expected && architecture && expected !== architecture)
        return fail(
          "The selected OS image architecture differs from the CPU architecture.",
          specs,
        );
      if (os.family !== "either") {
        const support = supportFor(
          cpu?.name ?? "Processor",
          field(cpu, "osSupport"),
          os,
        );
        return support.status === "verified" && expected && !architecture
          ? unknown(
              "processor architecture for the selected image",
              undefined,
              specs,
            )
          : { ...support, specs };
      }
      return compare(
        architecture && expected ? architecture === expected : undefined,
        "Operating system architecture",
        specs,
      );
    },
  ),
  rule(
    "windows-platform",
    "Windows 11 platform firmware",
    "Confirm UEFI, Secure Boot capability and TPM in the motherboard's installed firmware.",
    ({ part, field, input }) => {
      const os = operatingSystem(input);
      if (os.family !== "windows" || !/^11(?:$|[ .-])/.test(os.version ?? ""))
        return na("Windows 11 is not explicitly selected.");
      const requirements = field("windows-11", "platformFirmware");
      if (!requirements)
        return unknown("the versioned Windows platform requirements");
      const features = field(part("motherboard"), "platformFirmware");
      if (
        features?.uefi === false ||
        features?.secureBootCapable === false ||
        (features?.tpmVersion !== undefined &&
          requirements.tpmVersion !== undefined &&
          features.tpmVersion < requirements.tpmVersion)
      )
        return fail(
          "The recorded firmware features do not meet Windows 11 platform requirements.",
        );
      return compare(
        features?.uefi &&
          features.secureBootCapable &&
          features.tpmVersion !== undefined &&
          requirements.tpmVersion !== undefined
          ? features.tpmVersion >= requirements.tpmVersion
          : undefined,
        "Windows 11 UEFI, Secure Boot capability and TPM",
      );
    },
  ),
  rule(
    "os-graphics",
    "Operating system graphics driver",
    "Confirm graphics driver support for the exact GPU or iGPU and intended operating system.",
    ({ part, field, input }) => {
      const os = operatingSystem(input);
      if (os.family === "either")
        return na("No graphics driver target was specified.");
      const gpu = part("gpu");
      const cpu = part("cpu");
      if (!gpu && cpu?.integratedGraphics === false)
        return na("No graphics device is selected.");
      const selected = gpu ?? cpu;
      const controller = field(selected, "controllers")?.find(
        (item) => item.kind === (gpu ? "graphics" : "integrated-graphics"),
      );
      return supportFor(
        controller?.model ??
          (gpu ? gpu.name : (cpu?.graphicsModel ?? "Integrated graphics")),
        controller
          ? field(controller.model, "osSupport")
          : gpu
            ? field(gpu, "osSupport")
            : undefined,
        gpu ? os : deviceOS(os, controller?.model ?? ""),
      );
    },
  ),
  rule(
    "os-controllers",
    "Operating system controller support",
    "Identify exact Ethernet, Wi-Fi, Bluetooth, audio, storage, USB and Thunderbolt/USB4 controllers and record driver evidence.",
    ({ part, field, input }) => {
      const os = operatingSystem(input);
      if (os.family === "either")
        return na("No operating system was requested.");
      const board = part("motherboard");
      const controllers = field(board, "controllers");
      if (!controllers?.length)
        return unknown(
          "the motherboard controller inventory and OS driver support",
        );
      return summarize(
        controllers.map(({ model }) =>
          supportFor(model, field(model, "osSupport"), deviceOS(os, model)),
        ),
        unknown("controller support"),
      );
    },
  ),
  rule(
    "cuda-device",
    "CUDA GPU and compute capability",
    "Select a documented NVIDIA CUDA device with the required compute capability.",
    ({ part, field, input }) => {
      const requested = cudaRequirement(input);
      if (!requested) return na("CUDA is not required.");
      const gpu = part("gpu");
      if (!gpu) return unknown("a selected NVIDIA GPU");
      const facts = field(gpu, "cuda");
      if (
        gpu.cuda === false ||
        (gpu.gpuManufacturer && gpu.gpuManufacturer.toLowerCase() !== "nvidia")
      )
        return fail("The selected GPU is documented as non-CUDA hardware.");
      if (!facts || !gpu.gpuManufacturer)
        return unknown(
          "NVIDIA GPU identity and documented CUDA compute capability",
        );
      return compare(
        requested.compute === undefined || facts.compute >= requested.compute,
        "CUDA compute capability",
        {
          computeCapability: facts.compute,
          minimum: requested.compute ?? "Unspecified",
        },
      );
    },
    (input) => cudaRequirement(input)?.importance ?? "required",
  ),
  rule(
    "cuda-runtime",
    "CUDA toolkit and driver",
    "Check the exact toolkit, driver and OS combination in NVIDIA's published compatibility tables.",
    ({ part, field, input }) => {
      const request = cudaRequirement(input);
      if (!request) return na("CUDA is not required.");
      if (!request.toolkit) return na("No CUDA toolkit version was requested.");
      const gpu = part("gpu");
      if (
        gpu?.cuda === false ||
        (gpu?.gpuManufacturer && gpu.gpuManufacturer.toLowerCase() !== "nvidia")
      )
        return na(
          "The device rule already reports this GPU does not support CUDA.",
        );
      const facts = field(gpu, "cuda");
      const os = operatingSystem(input);
      const toolkits = field(gpu, "cudaToolkits") ?? facts?.toolkits;
      if (!toolkits)
        return unknown("documented CUDA toolkit versions for this GPU");
      if (!toolkits.includes(request.toolkit))
        return unknown(
          "support evidence for the requested CUDA toolkit version",
        );
      if (os.family === "either")
        return unknown("a target OS for the requested CUDA toolkit");
      const compatible = facts?.drivers?.find(
        (item) => item.toolkit === request.toolkit && item.family === os.family,
      );
      const support = field(gpu, "osSupport");
      const osDriver = supportFor(gpu?.name ?? "GPU", support, os);
      if (osDriver.status !== "verified") return osDriver;
      const recordedDriver = support?.find(
        (item) => item.family === os.family && item.minDriver,
      )?.minDriver;
      const minimum = compatible?.minDriver ?? recordedDriver;
      if (!minimum)
        return unknown("the minimum CUDA driver for this GPU, OS, and toolkit");
      const meets = os.driver ? numericVersion(os.driver, minimum) : undefined;
      return compare(meets, "CUDA driver version", {
        minimum,
        installed: os.driver ?? "Unknown",
      });
    },
    (input) => cudaRequirement(input)?.importance ?? "required",
  ),
];

function cudaRequirement(input: ValidatedContext) {
  return (
    input.options.cuda ??
    (input.requirements?.minimums?.cuda
      ? {
          toolkit: undefined,
          compute: undefined,
          importance: "required" as const,
        }
      : undefined)
  );
}

export function networking(
  evaluation: Evaluation,
  mandatory: boolean,
): Verdict {
  const requirements = (evaluation.input.options.networking ?? []).filter(
    (item) => (item.importance === "required") === mandatory,
  );
  if (!requirements.length)
    return na("No networking capability was requested at this priority.");
  const board = evaluation.part("motherboard");
  const controllers = evaluation.field(board, "controllers");
  const os = operatingSystem(evaluation.input);
  return summarize(
    requirements.map(({ kind }) => {
      const devices = controllers?.filter((item) => item.kind === kind);
      if (!devices?.length)
        return unknown(`${kind} controller or an evidenced expansion adapter`);
      if (os.family === "either")
        return pass(`The board documents a ${kind} controller.`);
      const results = devices.map(({ model }) =>
        supportFor(
          model,
          evaluation.field(model, "osSupport"),
          deviceOS(os, model),
        ),
      );
      return (
        results.find(({ status }) => status === "verified") ??
        summarize(results, unknown(`${kind} driver support`))
      );
    }),
    na("No networking capability was requested."),
  );
}
