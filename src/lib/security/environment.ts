import "server-only";
import { validateEnvironment } from "@/lib/validation/environment";

export const publicOnlyDeployment = () =>
  process.env.RIGPILOT_PUBLIC_ONLY === "true" ||
  ["deploy-preview", "branch-deploy"].includes(process.env.CONTEXT ?? "");

export const serverEnvironment = () =>
  validateEnvironment(publicOnlyDeployment() ? {} : process.env);
