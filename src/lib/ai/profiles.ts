import type { workloadSchema } from "@/schemas/domain";
import type { objective, objectiveWeights } from "@/schemas/planning";
import type { z } from "zod";
type Workload = z.infer<typeof workloadSchema>;
type Objective = z.infer<typeof objective>;
export const profileVersion = "rigpilot-profiles-1";
export const workloadNames: Record<Workload, string> = {
  gaming: "Gaming",
  development: "Software development",
  linux: "Linux workstation",
  "machine-learning": "Machine learning",
  office: "Office",
  nas: "Network storage",
  general: "General purpose",
  productivity: "General productivity",
  analytics: "Data analytics",
  virtualization: "Virtualization",
  "video-editing": "Video editing",
  rendering: "Rendering",
  streaming: "Streaming",
  scientific: "Scientific computing",
};
type Profile = { name: string; workloads: Workload[]; priorities: Objective[] };
export const profiles: Record<string, Profile> = {
  office: {
    name: "Economical office PC",
    workloads: ["office"],
    priorities: ["cost", "quiet", "energy"],
  },
  development: {
    name: "Software development workstation",
    workloads: ["development"],
    priorities: ["cpu", "ram", "storage"],
  },
  linux: {
    name: "Linux productivity workstation",
    workloads: ["linux", "productivity"],
    priorities: ["cpu", "energy", "quiet"],
  },
  displays: {
    name: "Multi-monitor workstation",
    workloads: ["productivity"],
    priorities: ["gpu", "ram", "quiet"],
  },
  gaming: {
    name: "Gaming PC",
    workloads: ["gaming"],
    priorities: ["gpu", "cpu", "cost"],
  },
  cuda: {
    name: "CUDA workstation",
    workloads: ["machine-learning"],
    priorities: ["gpu", "ram", "storage"],
  },
  analytics: {
    name: "Data analytics workstation",
    workloads: ["analytics"],
    priorities: ["ram", "cpu", "storage"],
  },
  rendering: {
    name: "Rendering workstation",
    workloads: ["rendering"],
    priorities: ["gpu", "cpu", "ram"],
  },
  virtualization: {
    name: "Virtualization workstation",
    workloads: ["virtualization"],
    priorities: ["ram", "cpu", "upgrade"],
  },
  nas: {
    name: "Network storage",
    workloads: ["nas"],
    priorities: ["storage", "energy", "upgrade"],
  },
  family: {
    name: "General-purpose family computer",
    workloads: ["general"],
    priorities: ["cost", "quiet", "upgrade"],
  },
};

export function suggestedWeights(
  workloads: Workload[],
  extra: Objective[] = [],
  selectedProfiles: string[] = [],
): z.infer<typeof objectiveWeights> {
  const result: z.infer<typeof objectiveWeights> = {};
  for (const [id, profile] of Object.entries(profiles)) {
    if (
      !selectedProfiles.includes(id) &&
      !workloads.some((workload) => profile.workloads.includes(workload))
    )
      continue;
    for (const [index, key] of profile.priorities.entries())
      result[key] = Math.min(100, (result[key] ?? 0) + (3 - index));
  }
  for (const key of extra) result[key] = Math.min(100, (result[key] ?? 0) + 4);
  return result;
}
