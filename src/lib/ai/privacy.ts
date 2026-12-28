import { parseRequirements } from "./deterministic";
import { fieldKeys, fields } from "./requirements";

export const geminiPrivacy =
  "Only allowlisted PC requirement values and generic workload words are prepared for Gemini. Google may use free-tier submissions and responses to improve products, with possible human review. Keep personal or confidential information out of cloud requests.";

const safeWorkTerms = new Set([
  "office",
  "rendering",
  "render",
  "multitasking",
  "gaming",
  "games",
  "streaming",
  "workstation",
  "productivity",
  "programming",
  "coding",
  "development",
  "java",
  "python",
  "rust",
  "docker",
  "containers",
  "virtualization",
  "virtualbox",
  "hypervisor",
  "analytics",
  "simulation",
  "scientific",
  "editing",
  "video",
  "browsing",
  "compile",
  "compilation",
  "blender",
  "nas",
  "machine",
  "learning",
  "training",
  "occasionally",
  "quiet",
  "compact",
  "efficient",
  "low",
  "power",
  "workloads",
  "pytorch",
  "tensorflow",
  "cad",
  "photoshop",
]);

export function minimizeCloudInput(request: string) {
  const sanitized = request.replace(
    /\S*(?:https?:\/\/|www\.|@|[\\/]\S|\.(?:com|net|org|dev|edu)\b)\S*/gi,
    " ",
  );
  const { rows } = parseRequirements(sanitized);
  const selected = fieldKeys.options.flatMap((field) =>
    fields[field].localOnly
      ? []
      : rows
          .filter((row) => row.field === field)
          .map(({ value, importance }) => ({ field, value, importance })),
  );
  // Reconstruct from known schemas and fixed vocabulary. Free-form text and original quotations stay local.
  const terms = [
    ...new Set(
      (sanitized.toLowerCase().match(/[a-z]+/g) ?? []).filter((term) =>
        safeWorkTerms.has(term),
      ),
    ),
  ].slice(0, 42);
  return JSON.stringify({
    requirements: selected.slice(0, 28),
    workloadTerms: terms,
  });
}
