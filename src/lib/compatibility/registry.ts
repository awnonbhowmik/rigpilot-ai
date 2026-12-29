import { platformRules } from "./rules/platform";
import { memoryRules } from "./rules/memory";
import { topologyRules } from "./rules/topology";
import { physicalRules } from "./rules/physical";
import { powerRules } from "./rules/power";
import { softwareRules } from "./rules/software";
import { displayRules } from "./rules/displays";
import { requirementRules } from "./rules/requirements";
import { accessoryRules } from "./rules/accessories";

const revised = new Set([
  "cpu-support",
  "bios-version",
  "memory-capacity",
  "gpu-clearance",
  "gpu-cross-section",
  "psu-length",
  "air-cooler-height",
  "storage-assignment",
  "pcie-assignment",
  "display-topology",
  "display-preferences",
]);
export const compatibilityRules = [
  ...platformRules,
  ...memoryRules,
  ...physicalRules,
  ...topologyRules,
  ...powerRules,
  ...softwareRules,
  ...displayRules,
  ...requirementRules,
  ...accessoryRules,
].map((rule) => (revised.has(rule.id) ? { ...rule, version: 2 } : rule));
