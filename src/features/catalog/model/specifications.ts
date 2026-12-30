import type { Component } from "@/types/domain";

const primarySpecs: Record<Component["kind"], [string, string][]> = {
  cpu: [
    ["socket", "Socket"],
    ["architecture", "Architecture"],
    ["cores", "Core count"],
    ["threads", "Threads"],
    ["baseClockGhz", "Base clock (GHz)"],
    ["boostClockGhz", "Boost clock (GHz)"],
    ["thermalDesignWatts", "TDP (W)"],
    ["integratedGraphics", "Integrated graphics"],
    ["graphicsModel", "Graphics model"],
    ["supportedMemory", "Supported memory"],
    ["memoryMaxGiB", "Maximum RAM (GiB)"],
    ["memoryChannels", "Memory channels"],
    ["ecc", "ECC support"],
  ],
  gpu: [
    ["graphicsProcessor", "Graphics processor"],
    ["gpuManufacturer", "GPU manufacturer"],
    ["memoryGiB", "VRAM (GiB)"],
    ["memoryType", "VRAM type"],
    ["boardPowerWatts", "Board power (W)"],
    ["lengthMm", "Length (mm)"],
    ["dimensions", "Dimensions (mm)"],
    ["slotsWide", "Slot thickness"],
    ["pcieInterface", "PCIe interface"],
    ["powerConnectors", "Power connectors"],
    ["ports", "Display outputs"],
    ["maxDisplays", "Maximum displays"],
    ["cuda", "CUDA support"],
  ],
  motherboard: [
    ["socket", "Socket"],
    ["chipset", "Chipset"],
    ["formFactor", "Form factor"],
    ["memoryGeneration", "RAM generation"],
    ["memorySlots", "DIMM slots"],
    ["maxMemoryGiB", "Maximum RAM (GiB)"],
    ["memorySpeedsMtps", "Memory speeds (MT/s)"],
    ["m2Slots", "M.2 slots"],
    ["m2Interfaces", "M.2 interfaces"],
    ["sataPorts", "SATA ports"],
    ["pcieSlots", "PCIe slots"],
    ["pcieInterfaces", "PCIe interfaces"],
    ["networking", "Networking"],
    ["usbPorts", "USB connectivity"],
    ["biosVersion", "BIOS support version"],
    ["biosFlashback", "BIOS flashback"],
    ["ecc", "ECC support"],
  ],
  memory: [
    ["generation", "RAM generation"],
    ["capacityGiB", "Kit capacity (GiB)"],
    ["moduleCount", "Modules per kit"],
    ["speedMtps", "Speed (MT/s)"],
    ["formFactor", "Module form factor"],
    ["casLatency", "CAS latency"],
    ["voltage", "Voltage (V)"],
    ["profiles", "Memory profiles"],
    ["ecc", "Error correction"],
    ["registered", "Registered memory"],
    ["dimmHeightMm", "Module height (mm)"],
  ],
  storage: [
    ["storageType", "Drive type"],
    ["capacityGB", "Capacity (GB)"],
    ["interface", "Protocol"],
    ["interfaceDetail", "Interface"],
    ["formFactor", "Form factor"],
    ["rpm", "Rotational speed (RPM)"],
  ],
  psu: [
    ["capacityWatts", "Rated power (W)"],
    ["efficiencyCertification", "Efficiency certification"],
    ["formFactor", "Form factor"],
    ["modularity", "Modularity"],
    ["lengthMm", "Length (mm)"],
    ["connectors", "Connectors"],
  ],
  case: [
    ["formFactor", "Case form factor"],
    ["supportedMotherboardSizes", "Supported motherboards"],
    ["maxGpuLengthMm", "GPU clearance (mm)"],
    ["maxGpuSlots", "GPU slot clearance"],
    ["maxCoolerHeightMm", "Cooler clearance (mm)"],
    ["dimensions", "Dimensions (mm)"],
    ["psuFormFactors", "Supported power supplies"],
    ["maxPsuLengthMm", "PSU clearance (mm)"],
    ["frontUsbPorts", "Front USB ports"],
  ],
  cooling: [
    ["supportedSockets", "Supported sockets"],
    ["heightMm", "Cooler height (mm)"],
    ["radiatorLengthMm", "Radiator length (mm)"],
    ["liquidCooled", "Liquid cooled"],
    ["fanCount", "Included fans"],
    ["fanSizeMm", "Fan size (mm)"],
  ],
};

export function specifications(part: Component) {
  return primarySpecs[part.kind].map(([field, label]) => {
    const value = Object.getOwnPropertyDescriptor(part, field)
      ?.value as unknown;
    return { field, label, value };
  });
}

export function displaySpec(value: unknown): string | undefined {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string" || typeof value === "number")
    return String(value);
  if (Array.isArray(value) && value.length) return value.join(", ");
  if (value && typeof value === "object") {
    const dimensions = ["lengthMm", "widthMm", "heightMm"].flatMap((axis) => {
      const size = Object.getOwnPropertyDescriptor(value, axis)?.value;
      return typeof size === "number"
        ? [`${axis.replace("Mm", "")}: ${size}`]
        : [];
    });
    if (dimensions.length) return dimensions.join(" · ");
  }
  return undefined;
}

export function sourceLabel(part: Component) {
  if (part.source.mode === "demonstration") return "Demo fixture";
  if (part.source.mode === "user") return "User-entered";
  return part.source.verifiedAt ? "Source-verified" : "External · unverified";
}
