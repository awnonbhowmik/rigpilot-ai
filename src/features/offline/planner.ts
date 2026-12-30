import { componentSchema } from "@/schemas/domain";
import type { Component } from "@/types/domain";
import { defaultRetailerPreferences } from "@/config/retailers";
import { formatCents } from "@/lib/validation/money";
import { parseRequirements } from "@/lib/ai/deterministic";
import { confirmBrief, reconciledReview } from "@/lib/ai/reconciliation";
import { compatibilityEngine } from "@/features/compatibility/model/engine";
import type { CompatibilitySettings } from "@/features/compatibility/model/context";
import {
  browserDraftStorageKey,
  draftSchema,
  editDraft,
  type Draft,
  type DraftAction,
} from "@/features/catalog/model/draft";
import {
  displayHardwareVisual,
  resolveHardwareVisual,
} from "@/lib/hardware/visuals";
import type { OptimizationInput } from "@/features/optimizer/model/context";
import type { OptimizerMessage } from "@/features/optimizer/model/worker";

const byId = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const status = (id: string, text: string) => {
  byId(id).textContent = text;
};
const search = byId<HTMLInputElement>("search");
const picker = byId<HTMLSelectElement>("part");
const brief = byId<HTMLTextAreaElement>("brief");
const optimize = byId<HTMLButtonElement>("optimize");
const initial: CompatibilitySettings = { options: {}, userEvidence: [] };
let settings = initial;
let draft: Draft = [];
let catalog: Component[] = [];
let loadingCatalog = 0;
let worker: Worker | undefined;

function list(id: string, lines: readonly string[]) {
  byId(id).replaceChildren(
    ...lines.map((line) => {
      const element = document.createElement("li");
      element.textContent = line;
      return element;
    }),
  );
}

function readDraft() {
  try {
    draft = draftSchema.parse(
      JSON.parse(localStorage.getItem(browserDraftStorageKey) ?? "[]"),
    );
  } catch {
    draft = [];
  }
  renderDraft();
}

function edit(action: DraftAction) {
  const updated = editDraft(draft, action);
  if (updated.error) {
    status("draft-status", updated.error);
    return;
  }
  draft = updated.draft;
  try {
    localStorage.setItem(browserDraftStorageKey, JSON.stringify(draft));
    status("draft-status", "Local draft saved in this browser.");
  } catch {
    status("draft-status", "Draft is available for this visit.");
  }
  renderDraft();
}

function renderDraft() {
  if (!draft.length) {
    list("draft", ["No parts selected."]);
    return;
  }
  byId("draft").replaceChildren(
    ...draft.map(({ part, locked, quantity }) => {
      const row = document.createElement("li");
      const visual = resolveHardwareVisual(part.kind, part);
      const unavailable = new Set<string>();
      const img = document.createElement("img");
      img.width = 48;
      img.height = 32;
      img.loading = "lazy";
      const label = document.createElement("small");
      const refreshImage = () => {
        const image = displayHardwareVisual(visual, true, unavailable);
        img.src = image.path;
        img.alt = image.alt;
        label.hidden = image.fallback;
        label.textContent = `· ${image.label}`;
        const attribution = image.attribution;
        if (attribution) {
          const source = document.createElement("a");
          source.href = attribution.source;
          source.textContent = attribution.credit;
          source.title = attribution.sourceTitle;
          const license = document.createElement("a");
          license.href = attribution.licenseUrl;
          license.textContent = attribution.license;
          label.append(
            " · ",
            source,
            " · ",
            license,
            ` · ${attribution.adaptation}`,
          );
        }
      };
      img.addEventListener("error", () => {
        const image = displayHardwareVisual(visual, true, unavailable);
        if (image.fallback) return;
        unavailable.add(image.path);
        refreshImage();
      });
      refreshImage();
      const action = document.createElement("button");
      action.type = "button";
      action.textContent = locked ? "Unlock" : "Remove";
      action.setAttribute("aria-label", `${action.textContent} ${part.name}`);
      action.addEventListener("click", () =>
        edit({ type: locked ? "toggle-lock" : "remove", id: part.id }),
      );
      row.append(
        img,
        ` ${quantity} × ${part.name}${locked ? " · Locked" : ""}`,
        " ",
        label,
        " ",
        action,
      );
      return row;
    }),
  );
}

function renderPicker() {
  const query = search.value.trim().toLowerCase();
  const matches = catalog.filter((part) =>
    `${part.name} ${part.modelNumbers?.join(" ") ?? ""}`
      .toLowerCase()
      .includes(query),
  );
  picker.replaceChildren(
    ...matches.slice(0, 50).map((part) => new Option(part.name, part.id)),
  );
  byId<HTMLButtonElement>("add").disabled = !matches.length;
}

async function publicParts(name: "discovery" | "optimizer") {
  const response = await fetch(`/catalog-data/${name}.json`, {
    credentials: "omit",
  });
  if (!response.ok) throw new Error("Public catalog is unavailable.");
  return componentSchema
    .array()
    .max(1200)
    .parse(await response.json());
}
async function load(name: "discovery" | "optimizer") {
  const request = ++loadingCatalog;
  try {
    const parts = await publicParts(name);
    if (request !== loadingCatalog) return;
    catalog = parts;
    status(
      "catalog-status",
      `${catalog.length} public parts available. Prices require an online check.`,
    );
  } catch {
    if (request !== loadingCatalog) return;
    status(
      "catalog-status",
      "This catalog is unavailable. Try the bundled optimizer pool.",
    );
  }
  renderPicker();
}

function interpret() {
  const text = brief.value.trim();
  if (text.length < 3 || text.length > 1500) {
    status("brief-status", "Enter between 3 and 1,500 characters.");
    return;
  }
  settings = initial;
  optimize.disabled = true;
  const review = reconciledReview(parseRequirements(text), initial, []);
  const { settings: interpreted, error } = confirmBrief({
    rows: Object.values(review.fields).map(({ row }) => row),
    previous: initial,
    draft,
    preferences: defaultRetailerPreferences,
    notes: text,
    weights: {},
  });
  const requirements = interpreted?.requirements;
  if (!requirements || !interpreted) {
    status(
      "brief-status",
      error ?? "Include a budget and describe the primary workload.",
    );
    return;
  }
  settings = interpreted;
  optimize.disabled = false;
  const notes: [string, string][] = [
    ["Workload", requirements.workload],
    ["Budget", formatCents(requirements.budgetCents)],
    ["Operating system", requirements.operatingSystem],
  ];
  if (requirements.minimums?.ramGiB)
    notes.push(["Memory", `${requirements.minimums.ramGiB} GiB`]);
  const fields = Object.values(review.fields).map(({ row }) => row);
  byId("requirements").replaceChildren(
    ...notes.flatMap(([label, value]) => {
      const term = document.createElement("dt"),
        description = document.createElement("dd");
      term.textContent = label;
      description.textContent = value;
      return [term, description];
    }),
  );
  status(
    "brief-status",
    `Review the interpreted brief. ${fields.filter(({ origin }) => origin === "unresolved").length} fields remain unresolved.`,
  );
}

function evaluate() {
  const report = compatibilityEngine.evaluate({ ...settings, draft });
  status(
    "result-status",
    `Compatibility: ${report.overall.replaceAll("-", " ")}.`,
  );
  list(
    "results",
    report.checks
      .filter((check) => check.status !== "not-applicable")
      .map(({ summary }) => summary),
  );
}

async function suggest() {
  const requirements = settings.requirements;
  if (!requirements || worker) return;
  optimize.disabled = true;
  status("result-status", "Loading the public optimizer pool…");
  try {
    const seed = await publicParts("optimizer");
    const job = new Worker("/offline/optimizer.js");
    worker = job;
    const finish = () => {
      job.terminate();
      worker = undefined;
      optimize.disabled = !settings.requirements;
    };
    job.onmessage = ({ data }: MessageEvent<OptimizerMessage>) => {
      if (data.type === "progress") {
        status("result-status", `Checking ${data.progress.category}…`);
      } else {
        finish();
        if (data.type === "error") {
          status("result-status", data.message);
          return;
        }
        const { candidates, diagnostics } = data.result;
        const limits = diagnostics.limits.length
          ? ` Search limits: ${diagnostics.limits.join(", ")}.`
          : "";
        status(
          "result-status",
          `${candidates.length} build options. Prices are unavailable offline.${limits}`,
        );
        list(
          "results",
          candidates.map(({ draft: parts }) =>
            parts
              .map(({ part, quantity }) => `${quantity} × ${part.name}`)
              .join(" · "),
          ),
        );
      }
    };
    job.onerror = () => {
      finish();
      status("result-status", "The offline optimizer could not start.");
    };
    job.postMessage({
      ...settings,
      requirements,
      components: seed,
      draft,
      evaluatedAt: new Date().toISOString(),
      offers: [],
    } satisfies OptimizationInput);
  } catch {
    worker?.terminate();
    worker = undefined;
    optimize.disabled = false;
    status(
      "result-status",
      "Download the offline planner before using the optimizer.",
    );
  }
}

function connection() {
  status(
    "connection",
    navigator.onLine
      ? "Online · Public planning"
      : "Offline · Saved public data",
  );
}

window.addEventListener("online", connection);
window.addEventListener("offline", connection);
window.addEventListener("storage", (event) => {
  if (event.key === browserDraftStorageKey) readDraft();
});
search.addEventListener("input", renderPicker);
byId("download").addEventListener("click", () => void load("discovery"));
byId("seed").addEventListener("click", () => void load("optimizer"));
byId("add").addEventListener("click", () => {
  const part = catalog.find(({ id }) => id === picker.value);
  if (part) edit({ type: "add", part });
});
brief.addEventListener("input", () => {
  if (settings === initial) return;
  settings = initial;
  optimize.disabled = true;
  byId("requirements").replaceChildren();
  status(
    "brief-status",
    "Interpret the revised workload before generating builds.",
  );
});
byId("interpret").addEventListener("click", interpret);
byId("check").addEventListener("click", evaluate);
optimize.addEventListener("click", () => void suggest());
connection();
readDraft();
renderPicker();
void load("optimizer");
