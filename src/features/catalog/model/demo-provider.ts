import { demoSource } from "@/config/demo";
import { componentSchema } from "@/schemas/domain";
import { createMemoryCatalog } from "./memory-provider";

const source = { ...demoSource, reference: "catalog-demo-v1" };
const entries = [
  {
    id: "demo-cpu-a",
    kind: "cpu",
    name: "Sample Socket A Processor",
    socket: "Fixture A",
    cores: 6,
    threads: 12,
  },
  {
    id: "demo-cpu-b",
    kind: "cpu",
    name: "Sample Socket B Processor",
    socket: "Fixture B",
    cores: 8,
    threads: 16,
  },
  {
    id: "demo-board-a",
    kind: "motherboard",
    name: "Sample Socket A Motherboard",
    socket: "Fixture A",
    memoryGeneration: "DDR5",
    formFactor: "ATX",
    memorySlots: 4,
  },
  {
    id: "demo-memory-4",
    kind: "memory",
    name: "Sample 16 GiB DDR4 Kit",
    generation: "DDR4",
    capacityGiB: 16,
    moduleCount: 2,
  },
  {
    id: "demo-memory-5",
    kind: "memory",
    name: "Sample 32 GiB DDR5 Kit",
    generation: "DDR5",
    capacityGiB: 32,
    moduleCount: 2,
  },
  {
    id: "demo-gpu",
    kind: "gpu",
    name: "Sample 16 GiB Graphics Card",
    memoryGiB: 16,
    lengthMm: 310,
  },
  {
    id: "demo-storage",
    kind: "storage",
    name: "Sample 2 TB NVMe SSD",
    storageType: "SSD",
    capacityGB: 2000,
    interface: "NVMe",
  },
  {
    id: "demo-psu",
    kind: "psu",
    name: "Sample 750 W Power Supply",
    capacityWatts: 750,
    formFactor: "ATX",
  },
  {
    id: "demo-case",
    kind: "case",
    name: "Sample ATX Mid Tower",
    supportedMotherboardSizes: ["ATX", "mATX"],
    maxGpuLengthMm: 335,
  },
  {
    id: "demo-cooling",
    kind: "cooling",
    name: "Sample Tower Cooler",
    heightMm: 155,
    supportedSockets: ["Fixture A"],
  },
];
export const demoComponents = entries.map((item) =>
  componentSchema.parse({ ...item, source, manufacturer: "RigPilot Fixtures" }),
);
export const demoCatalog = createMemoryCatalog("demo", demoComponents);
