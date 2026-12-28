import { platformRules } from "./rules/platform";
import { memoryRules } from "./rules/memory";
import { topologyRules } from "./rules/topology";
import { physicalRules } from "./rules/physical";
import { powerRules } from "./rules/power";
import { softwareRules } from "./rules/software";
import { displayRules } from "./rules/displays";
import { requirementRules } from "./rules/requirements";

export const compatibilityRules = [
  ...platformRules,
  ...memoryRules,
  ...physicalRules,
  ...topologyRules,
  ...powerRules,
  ...softwareRules,
  ...displayRules,
  ...requirementRules,
];
