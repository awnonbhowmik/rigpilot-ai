import { performance } from "node:perf_hooks";
import { parseRequirements } from "@/lib/ai/deterministic";
import { workstationExample } from "@/lib/ai/requirements";

const examples = [
  workstationExample,
  "Between $600 and $900 for gaming at 1440p 120 Hz with two monitors and at least 16 GB RAM.",
  "Budget $1,200 for a NAS and scientific computing. Two 4 TB HDDs, plus an NVMe SSD. Debian 13 and Ethernet.",
  "Under $500 for an office PC, quiet air cooling, no discrete GPU, and an energy-efficient Mini-ITX case.",
  "An economical Linux workstation for Java, no CUDA, prefer 32 GB RAM. New or refurbished parts, free shipping.",
  "Ubuntu 24.04 and Windows-only software. 32 GB RAM, but 16 GB RAM could suffice. Free home delivery, paid shipping is fine.",
  "Budget $800 with RAM of 16 GB, 1 TB SSD, gaming and OBS. 4K 60 Hz and one monitor. No Amazon.",
  "A virtual machine host for analytics. Prefer Intel CPU, at least 12 cores and 64 GiB RAM. Wait for a sale.",
];
for (let i = 0; i < 300; i++) parseRequirements(examples[i % examples.length]);
const timing = Array.from({ length: 10000 }, (_, index) => {
  const before = performance.now();
  parseRequirements(examples[index % examples.length]);
  return performance.now() - before;
}).sort((a, b) => a - b);
console.log(
  JSON.stringify(
    {
      runtime: process.version,
      inputs: examples.length,
      runs: timing.length,
      medianMs: Number(timing[timing.length / 2].toFixed(4)),
      p95Ms: Number(timing[Math.ceil(timing.length * 0.95) - 1].toFixed(4)),
    },
    null,
    2,
  ),
);
