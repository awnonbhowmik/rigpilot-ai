"use client";

import {
  acquiredAccessories,
  buildAcquisition,
} from "@/lib/tracking/acquisition";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { catalogURL } from "@/lib/catalog/links";
import {
  useOwnerPerformance,
  usePublicBenchmarks,
} from "@/components/performance/client";
import { recommendationProfile, workloadSchema } from "@/schemas/domain";
import {
  acquisitionRequirements,
  getPrivateBuild,
  usePrivateBuild,
} from "@/components/tracking/session";
import { trackingRequest } from "@/components/tracking/client";
import {
  availableUnits,
  buildBudget,
  optimizationStock,
} from "@/lib/tracking/accounting";
import { componentOf, hardwareName } from "@/lib/tracking/model";
import type { Workspace } from "@/lib/tracking/store";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CatalogAttribution } from "@/components/catalog/source-info";
import {
  getCompatibilitySettings,
  saveCompatibilitySettings,
  useCompatibilitySettings,
} from "@/components/builder/compatibility-store";
import {
  applyGeneratedDraft,
  getManualDraft,
  useManualDraft,
} from "@/components/builder/draft-store";
import {
  ownerRequest,
  temporaryOffers,
  type OwnerSettings,
} from "@/components/retailers/client";
import { compatibilityEngine } from "@/lib/compatibility/engine";
import { draftKey, knownConflict } from "@/lib/optimization/candidates";
import { buildCosts } from "@/lib/optimization/costing";
import {
  optimizationContextSchema,
  resolvedOptions,
  optimizerOfferSchema,
  type OptimizationInput,
  type OptimizerOffer,
} from "@/lib/optimization/context";
import {
  fullOptimizerReport,
  scopedCompatibility,
} from "@/lib/optimization/engine";
import {
  detailedOptimizationSchema,
  type OptimizedBuild,
} from "@/lib/optimization/result";
import { restrictPurchasing } from "@/lib/optimization/pricing-plan";
import type { OptimizerMessage } from "@/lib/optimization/worker";
import type { Draft } from "@/lib/catalog/draft";
import { formatCents, parseDollarInput } from "@/lib/validation/money";
import { componentSchema } from "@/schemas/domain";
import { objectives } from "@/schemas/planning";
import type { Component } from "@/types/domain";
import type { RetailerResult } from "@/schemas/retailer";
import { demonstrationInput } from "./demo";
import { OptimizerPrices, normalizeSavedOffers } from "./prices";
import { OptimizeResults } from "./results";
import {
  publishOptimization,
  rememberApplied,
  useOptimizerSession,
} from "./session";

const scopes = {
  quick: {
    perCategory: 8,
    beam: 12,
    iterations: 900,
    completed: 36,
    milliseconds: 1_600,
  },
  standard: {
    perCategory: 12,
    beam: 24,
    iterations: 2_400,
    completed: 72,
    milliseconds: 3_500,
  },
  wider: {
    perCategory: 24,
    beam: 40,
    iterations: 4_800,
    completed: 100,
    milliseconds: 6_000,
  },
} as const;
const catalogSchema = z.array(componentSchema).min(1).max(400);
type Stock = NonNullable<OptimizationInput["owned"]>[number];
type Review = { build: OptimizedBuild; expected: string; change?: Component };
const quoteLimit = 200;

export function OptimizerWorkspace({ owner }: { owner: boolean }) {
  const settings = useCompatibilitySettings();
  const draft = useManualDraft();
  const { result, input } = useOptimizerSession();
  const resumed = usePrivateBuild();
  const publicData = usePublicBenchmarks();
  const performance = useOwnerPerformance(owner, false);
  const [benchmarkWorkload, setBenchmarkWorkload] =
    useState<OptimizationInput["benchmarkWorkload"]>();
  const [profiles, setProfiles] = useState<
    NonNullable<OptimizationInput["profiles"]>
  >(["economical", "balanced", "maximum-performance"]);
  const [inventory, setInventory] = useState<Workspace>();
  const [picked, setPicked] = useState(resumed.selected);
  const [inventoryError, setInventoryError] = useState("");
  const [catalog, setCatalog] = useState<Component[]>([]);
  const [catalogNote, setCatalogNote] = useState("");
  const [imported, setImported] = useState<Component[]>([]);
  const [loadingImported, setLoadingImported] = useState(false);
  const [scope, setScope] = useState<keyof typeof scopes>("standard");
  const [stock, setStock] = useState<Stock[]>(input?.owned ?? []);
  const [tax, setTax] = useState(
    input?.taxBasisPoints === undefined
      ? ""
      : String(input.taxBasisPoints / 100),
  );
  const [weights, setWeights] = useState<OptimizationInput["objectives"]>(
    input?.objectives,
  );
  const [quotes, setQuotes] = useState<OptimizerOffer[]>(
    input?.offers
      ?.filter(
        ({ offer }) =>
          offer.source.mode !== "demonstration" &&
          (offer.source.mode === "user" || owner),
      )
      .map((quote) => optimizerOfferSchema.parse(quote)) ?? [],
  );
  const [shopping, setShopping] = useState<OwnerSettings>();
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [review, setReview] = useState<Review>();
  const worker = useRef<Worker | undefined>(undefined);
  const router = useRouter();
  const request = useRef<AbortController | undefined>(undefined);

  function catalogHints() {
    const locked = draft.filter(({ locked }) => locked).map(({ part }) => part);
    const cpu = locked.find((part) => part.kind === "cpu");
    const board = locked.find((part) => part.kind === "motherboard");
    const build = settings.requirements;
    const plan = build?.planning;
    const requiredDisplays = (settings.options.displays ?? []).reduce(
      (sum, { importance, quantity }) =>
        importance === "required" ? sum + quantity : sum,
      0,
    );
    const hints = {
      socket:
        board?.socket ??
        cpu?.socket ??
        (plan?.priorities?.platform === "required"
          ? plan.cpuPlatform
          : undefined),
      memory:
        board?.memoryGeneration ??
        (plan?.priorities?.ddr === "required" ? plan.ddr : undefined),
      cpuVendor: plan?.cpuVendor,
      gpuVendor: plan?.gpuVendor,
      form: settings.options.caseFormFactor?.value ?? plan?.caseFormFactor,
      workload: benchmarkWorkload ?? build?.workload,
      vram:
        settings.options.vramGiB?.importance === "required"
          ? settings.options.vramGiB.value
          : undefined,
      displays:
        Math.max(requiredDisplays, build?.minimums?.monitors ?? 0) || undefined,
      ram: settings.options.ramGiB?.value ?? build?.minimums?.ramGiB,
      storage: settings.options.storageGB?.value ?? build?.minimums?.storageGB,
      gpuLength: locked.find((part) => part.kind === "case")?.maxGpuLengthMm,
      cuda:
        settings.options.cuda?.importance === "required" ||
        build?.minimums?.cuda
          ? "true"
          : undefined,
    };
    return new URLSearchParams(
      Object.entries(hints).flatMap(([key, value]) =>
        value === undefined ? [] : [[key, String(value)]],
      ),
    );
  }

  async function loadImported() {
    const hints = catalogHints();
    setLoadingImported(true);
    setImported([]);
    try {
      const response = await fetch(`/api/owner/optimizer-catalog?${hints}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
      });
      if (!response.ok) throw new Error();
      const rows = z
        .object({ items: componentSchema.array().max(96) })
        .parse(await response.json()).items;
      setImported(rows);
      setCatalogNote(
        rows.length
          ? `${rows.length} bounded candidates loaded from the canonical database. Compatibility and pricing still need evaluation.`
          : "No imported catalog candidates matched. The curated pool is available.",
      );
    } catch {
      setCatalogNote(
        "The imported catalog is unavailable. The curated pool is available.",
      );
    } finally {
      setLoadingImported(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    const load = async (name: string) => {
      const response = await fetch(`/catalog-data/${name}.json`, {
        signal: controller.signal,
      });
      if (!response.ok) throw new Error("Catalog unavailable");
      return catalogSchema.parse(await response.json());
    };
    load("optimizer")
      .then((parts) => setCatalog(parts))
      .catch(async () => {
        if (controller.signal.aborted) return;
        try {
          setCatalog(await load("sample"));
          setCatalogNote("The bundled fallback pool is in use.");
        } catch {
          if (!controller.signal.aborted)
            setCatalogNote(
              "The hardware pool is unavailable. Reload to try again.",
            );
        }
      });
    return () => {
      controller.abort();
      request.current?.abort();
      worker.current?.terminate();
    };
  }, []);

  useEffect(() => {
    if (!owner) return;
    const controller = new AbortController();
    ownerRequest<OwnerSettings>("settings", undefined, controller.signal)
      .then(setShopping)
      .catch(() => {
        if (!controller.signal.aborted) setShopping(undefined);
      });
    return () => controller.abort();
  }, [owner]);

  function addQuotes(additions: OptimizerOffer[]) {
    setQuotes((items) =>
      [
        ...new Map(
          [...items, ...additions].map((item) => [item.offer.id, item]),
        ).values(),
      ].slice(-quoteLimit),
    );
  }
  async function refreshStatus() {
    if (!owner) return;
    try {
      const status = await ownerRequest<OwnerSettings>("settings");
      setShopping(status);
      return status;
    } catch {
      setShopping(undefined);
      return undefined;
    }
  }
  function cancel() {
    request.current?.abort();
    worker.current?.terminate();
    worker.current = undefined;
    setRunning(false);
    setProgress("");
    setMessage("Generation cancelled.");
  }
  function launch(raw: OptimizationInput) {
    setReview(undefined);
    setMessage("");
    setError("");
    setProgress("Preparing hardware candidates…");
    setRunning(true);
    worker.current?.terminate();
    try {
      const next = new Worker(
        new URL("../../lib/optimization/worker.ts", import.meta.url),
        { type: "module" },
      );
      worker.current = next;
      const finish = () => {
        next.terminate();
        if (worker.current === next) worker.current = undefined;
        setRunning(false);
        setProgress("");
      };
      next.onerror = () => {
        finish();
        setError(
          "The optimizer worker could not load. Reload the page and try again.",
        );
      };
      next.onmessage = (event: MessageEvent<OptimizerMessage>) => {
        if (worker.current !== next) return;
        const value = event.data;
        if (value.type === "progress") {
          setProgress(
            `Checking ${value.progress.category} · ${value.progress.considered} choices evaluated.`,
          );
          return;
        }
        finish();
        if (value.type === "error") {
          setError(value.message);
          return;
        }
        const validated = detailedOptimizationSchema.safeParse(value.result);
        if (!validated.success) {
          setError("The optimizer returned an invalid report.");
          return;
        }
        publishOptimization(validated.data, raw);
      };
      next.postMessage(raw);
    } catch {
      setRunning(false);
      setProgress("");
      setError("This browser could not start the optimizer worker.");
    }
  }
  useEffect(() => {
    if (!owner) return;
    const controller = new AbortController();
    trackingRequest<Workspace>("", undefined, controller.signal)
      .then(setInventory)
      .catch(() => {
        if (!controller.signal.aborted)
          setInventoryError("Stored inventory is unavailable.");
      });
    return () => controller.abort();
  }, [owner, resumed.build]);

  async function purchasingContext(signal?: AbortSignal) {
    const active = getPrivateBuild().build;
    const current = getCompatibilitySettings();
    if (!current.requirements)
      throw new Error("Confirm build requirements before optimizing.");
    if (!owner || (!active && !picked.length))
      return {
        requirements: current.requirements,
        owned: owner ? [] : stock,
        draft: getManualDraft(),
      };

    const ledger = await trackingRequest<Workspace>("", undefined, signal);
    const latest = ledger.builds.find(({ id }) => id === active?.id);
    if (active && latest?.revision !== active.revision)
      throw new Error(
        "The saved build changed. Resume its latest revision in My Builds.",
      );
    const { owned, pinned } = optimizationStock(latest, ledger, picked);
    const working = getManualDraft();
    const draft = working.slice();
    for (const entry of pinned) {
      const index = draft.findIndex(({ part }) => part.id === entry.part.id);
      if (index < 0) draft.push(entry);
      else if (draft[index].quantity < entry.quantity)
        throw new Error(
          "A recorded purchase has more units than the current draft. Resume the build again.",
        );
      else draft[index] = { ...draft[index], locked: true };
    }
    const requirements = acquisitionRequirements(
      current.requirements,
      latest ? buildBudget(latest, ledger).spentCents : 0,
    );
    const acquisition = buildAcquisition(
      draft,
      current.options,
      latest?.id,
      ledger,
    );
    const assigned = new Set(
      acquisition.rows
        .filter(({ assigned }) => assigned)
        .map(({ part }) => part.id),
    );
    return {
      requirements,
      owned,
      draft: draft.map((entry) =>
        assigned.has(entry.part.id) ? { ...entry, locked: true } : entry,
      ),
      acquiredAccessories: acquiredAccessories(acquisition),
    };
  }

  async function generate() {
    const current = getCompatibilitySettings();
    if (!current.requirements || !catalog.length) return;
    const parsedTax = tax.trim() ? Number(tax) : undefined;
    if (
      parsedTax !== undefined &&
      (!Number.isFinite(parsedTax) ||
        parsedTax < 0 ||
        parsedTax > 30 ||
        !/^\d{1,2}(?:\.\d{1,2})?$/.test(tax.trim()))
    ) {
      setError(
        "Enter a tax estimate between 0 and 30 percent with at most two decimal places.",
      );
      return;
    }
    const abort = new AbortController();
    request.current?.abort();
    request.current = abort;
    setRunning(true);
    setError("");
    setMessage("");
    setProgress("Checking known prices…");
    let availableQuotes = quotes;
    let purchasing: Awaited<ReturnType<typeof purchasingContext>>;
    try {
      purchasing = await purchasingContext(abort.signal);
    } catch (failure) {
      if (!abort.signal.aborted) {
        setRunning(false);
        setProgress("");
        setError(
          failure instanceof Error
            ? failure.message
            : "Inventory could not be validated.",
        );
      }
      return;
    }
    if (abort.signal.aborted) return;
    let prefs = purchasing.requirements.preferences;
    if (owner) {
      try {
        const config = await ownerRequest<OwnerSettings>(
          "settings",
          undefined,
          abort.signal,
        ).catch(() => undefined);
        if (abort.signal.aborted) return;
        setShopping(config);
        let savedQuotes: OptimizerOffer[] = [];
        if (config) {
          const restricted = restrictPurchasing(prefs, config.preferences);
          if (!restricted)
            throw new Error(
              "The brief and owner purchasing settings disagree on retailers, condition or delivery ZIP.",
            );
          prefs = restricted;
          const saved = await ownerRequest<{ offers: RetailerResult[] }>(
            "offers",
            undefined,
            abort.signal,
          ).catch(() => undefined);
          if (abort.signal.aborted) return;
          savedQuotes = normalizeSavedOffers([
            ...temporaryOffers.read(),
            ...(saved?.offers ?? []),
          ]);
        }
        const relevant = config
          ? quotes
          : quotes.filter(({ offer }) => offer.source.mode === "user");
        availableQuotes = [
          ...new Map(
            [...savedQuotes, ...relevant].map((item) => [item.offer.id, item]),
          ).values(),
        ].slice(-quoteLimit);
      } catch (failure) {
        if (!abort.signal.aborted) {
          setRunning(false);
          setProgress("");
          setError(
            failure instanceof Error
              ? failure.message
              : "The existing owner offers are unavailable.",
          );
        }
        return;
      }
    }
    setProgress("Selecting relevant catalog candidates…");
    const candidateSet = await fetch(
      `/api/catalog/candidates?${catalogHints()}`,
      {
        cache: "no-store",
        signal: AbortSignal.any([abort.signal, AbortSignal.timeout(2500)]),
      },
    )
      .then(async (response) =>
        response.ok
          ? z
              .object({ items: componentSchema.array().max(128) })
              .parse(await response.json()).items
          : [],
      )
      .catch(() => []);
    if (abort.signal.aborted) return;
    launch({
      ...current,
      ...purchasing,
      requirements: { ...purchasing.requirements, preferences: prefs },
      components: [
        ...new Map(
          [...catalog, ...candidateSet, ...imported].map((part) => [
            part.id,
            part,
          ]),
        ).values(),
      ],
      profiles,
      benchmarkWorkload,
      benchmarks: [
        ...(publicData.records ?? []),
        ...(performance.data?.measurements.map(({ data }) => data) ?? []),
      ].slice(0, 600),
      ownershipInputs: (performance.data?.scenarios ?? [])
        .flatMap(({ data }) =>
          data.candidateKey
            ? [
                {
                  key: data.candidateKey,
                  energy: data.candidatePower,
                  costs: data.candidate,
                },
              ]
            : [],
        )
        .slice(0, 25),
      offers: availableQuotes,
      evaluatedAt: new Date().toISOString(),
      taxBasisPoints:
        parsedTax === undefined ? undefined : Math.round(parsedTax * 100),
      objectives: weights,
      limits: scopes[scope],
    });
  }

  function saveOwned(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const part = draft.find(
      ({ part }) => part.id === form.get("component"),
    )?.part;
    const qty = Number(form.get("quantity"));
    const prior = String(form.get("paid") ?? "").trim();
    const replacement = String(form.get("replacement") ?? "").trim();
    const model = optimizationContextSchema.shape.owned.safeParse(
      part
        ? [
            {
              part,
              quantity: qty,
              incurredPerUnitCents: prior ? parseDollarInput(prior) : undefined,
              replacementPerUnitCents: replacement
                ? parseDollarInput(replacement)
                : undefined,
            },
          ]
        : [],
    );
    if (
      !model.success ||
      !model.data.length ||
      (prior && parseDollarInput(prior) === null) ||
      (replacement && parseDollarInput(replacement) === null)
    ) {
      setError(
        "Choose a draft part and enter a valid owned quantity and any known costs.",
      );
      return;
    }
    setError("");
    const owned = model.data[0];
    setStock((items) => [
      ...items.filter((item) => item.part.id !== owned.part.id),
      owned,
    ]);
  }

  async function applyBuild() {
    if (!review || !input || review.build.illustrative) return;
    const current = getCompatibilitySettings();
    const currentDraft = getManualDraft();
    let freshContext: Awaited<ReturnType<typeof purchasingContext>>;
    try {
      freshContext = await purchasingContext();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Inventory could not be validated.",
      );
      return;
    }
    const req = freshContext.requirements;
    if (
      !req ||
      JSON.stringify({
        ...req,
        preferences: input.requirements.preferences,
      }) !== JSON.stringify(input.requirements) ||
      JSON.stringify(current.options) !== JSON.stringify(input.options) ||
      JSON.stringify(current.userEvidence) !==
        JSON.stringify(input.userEvidence) ||
      JSON.stringify(freshContext.owned) !==
        JSON.stringify(input.owned ?? []) ||
      JSON.stringify(freshContext.acquiredAccessories) !==
        JSON.stringify(input.acquiredAccessories) ||
      JSON.stringify(currentDraft) !== review.expected
    ) {
      setError(
        "Requirements, owned parts, evidence or the draft changed after generation. Re-optimize before applying.",
      );
      return;
    }
    let preferences = req.preferences;
    if (owner) {
      const config = await refreshStatus();
      if (config) {
        const restricted = restrictPurchasing(preferences, config.preferences);
        if (!restricted) {
          setError("Owner pricing settings no longer match the brief.");
          return;
        }
        preferences = restricted;
      } else if (
        review.build.purchases.some(
          ({ offer }) => offer?.source.mode === "external",
        )
      ) {
        setError(
          "Availability of owner pricing could not be verified. Re-optimize with current prices.",
        );
        return;
      }
    }
    if (
      getCompatibilitySettings() !== current ||
      JSON.stringify(getManualDraft()) !== review.expected
    ) {
      setError(
        "Settings or the draft changed during review. Re-optimize before applying.",
      );
      return;
    }
    const parsed = optimizationContextSchema.safeParse({
      ...input,
      ...current,
      offers: input.offers?.filter(
        ({ offer }) => owner || offer.source.mode === "user",
      ),
      draft: freshContext.draft,
      requirements: { ...req, preferences },
      evaluatedAt: new Date().toISOString(),
    });
    if (!parsed.success) {
      setError("The generated configuration could not be revalidated.");
      return;
    }
    const fresh = parsed.data;
    const compatibility = fullOptimizerReport(
      compatibilityEngine,
      { ...fresh, options: resolvedOptions(fresh) },
      review.build.draft,
    );
    const priced = buildCosts(fresh).budget(review.build.draft);
    if (
      (review.build.budget.status === "verified" &&
        priced.budget.status !== "verified") ||
      review.build.orders?.some(
        ({ id }) => !priced.orders?.some((order) => order.id === id),
      ) ||
      review.build.purchases.some(
        (line) =>
          line.offer &&
          !priced.purchases.find(
            (current) => current.componentId === line.componentId,
          )?.offer,
      )
    ) {
      setError(
        "A selected quote no longer qualifies. Refresh it or enter a checked price, then re-optimize.",
      );
      return;
    }
    if (
      compatibility.hardConstraints === "conflict" ||
      priced.budget.status === "violation" ||
      review.build.draft.some(({ part }) => knownConflict(fresh, part))
    ) {
      setError(
        "Current hardware evidence or pricing conflicts with the selected configuration. Re-optimize.",
      );
      return;
    }
    const saved = applyGeneratedDraft(
      review.build.draft,
      review.expected,
      req.lockedComponentIds,
    );
    if (saved.error) {
      setError(saved.error);
      return;
    }
    const scoped = scopedCompatibility(fresh, review.build.draft);
    if (
      scoped.options?.bios !== current.options.bios ||
      scoped.options?.boardRevision !== current.options.boardRevision
    )
      saveCompatibilitySettings({
        options: optimizationContextSchema.shape.options.parse(scoped.options),
      });
    rememberApplied({ ...review.build, ...priced, compatibility }, fresh);
    setReview(undefined);
    setError("");
    setMessage("Configuration applied to the Manual Builder.");
    if (review.change)
      router.push(
        catalogURL({
          kind: review.change.kind,
          pick: "replace",
          replace: review.change.id,
        }),
      );
  }

  const requirements = settings.requirements;
  const displayedWeights = weights ?? requirements?.planning?.objectives ?? {};
  const preferences = requirements?.preferences;
  return (
    <div className="optimizer-workspace">
      {!requirements && (
        <Card className="feature-card">
          <h2>Confirm your build brief</h2>
          <p>
            Set a budget and review your hardware requirements in AI Builder.
          </p>
          <Button asChild>
            <Link href="/builder">Open AI Builder</Link>
          </Button>
        </Card>
      )}
      {requirements && (
        <Card className="feature-card optimizer-diagnostics">
          <h2>Confirmed requirements</h2>
          <dl className="detail-list">
            <div>
              <dt>Budget ceiling</dt>
              <dd>
                {requirements.planning?.budgetCeilingExclusive
                  ? "Under "
                  : "Up to "}
                {formatCents(requirements.budgetCents)}
              </dd>
            </div>
            <div>
              <dt>Workload and OS</dt>
              <dd>
                {requirements.workload} ·{" "}
                {settings.options.os?.distribution ??
                  requirements.operatingSystem}
              </dd>
            </div>
            <div>
              <dt>Displays</dt>
              <dd>
                {Math.max(
                  requirements.minimums?.monitors ?? 0,
                  settings.options.displays
                    ?.filter(({ importance }) => importance === "required")
                    .reduce((n, item) => n + item.quantity, 0) ?? 0,
                )}{" "}
                regular ·{" "}
                {settings.options.peripherals?.reduce(
                  (n, item) => n + item.quantity,
                  0,
                ) ?? 0}{" "}
                peripheral devices
              </dd>
            </div>
            <div>
              <dt>CUDA</dt>
              <dd>
                {settings.options.cuda?.importance ??
                  (requirements.minimums?.cuda ? "required" : "unspecified")}
              </dd>
            </div>
            <div>
              <dt>RAM target</dt>
              <dd>
                {settings.options.ramGiB
                  ? `${settings.options.ramGiB.value} GiB · ${settings.options.ramGiB.importance}`
                  : requirements.minimums?.ramGiB
                    ? `${requirements.minimums.ramGiB} GiB · required`
                    : "Unspecified"}
              </dd>
            </div>
            <div>
              <dt>Delivery</dt>
              <dd>
                {requirements.preferences.requireFreeHomeDelivery
                  ? "Free home delivery required"
                  : "Confirmed retailer preferences"}
              </dd>
            </div>
            <div>
              <dt>Catalog pool</dt>
              <dd>{catalog.length || "Loading"} candidates</dd>
            </div>
          </dl>
          {!!requirements.planning?.provenance?.length && (
            <details>
              <summary>Review all confirmed preferences</summary>
              <ul>
                {requirements.planning.provenance
                  .filter(({ value }) => value !== undefined)
                  .map(({ key, value, importance }) => (
                    <li key={key}>
                      {key} ·{" "}
                      {Array.isArray(value) ? value.join(", ") : String(value)}{" "}
                      · {importance ?? "recorded"}
                    </li>
                  ))}
              </ul>
            </details>
          )}
          <p className="muted">{catalogNote || publicData.error}</p>
          {owner && (
            <Button
              type="button"
              variant="outline"
              disabled={running || loadingImported}
              onClick={() => void loadImported()}
            >
              {loadingImported
                ? "Loading imported candidates…"
                : "Include imported catalog candidates"}
            </Button>
          )}
          <details>
            <summary>Benchmarks and recommendation profiles</summary>
            <label>
              Benchmark workload
              <select
                value={benchmarkWorkload ?? ""}
                onChange={({ target }) =>
                  setBenchmarkWorkload(
                    workloadSchema.safeParse(target.value).data,
                  )
                }
              >
                <option value="">Confirmed workload</option>
                {workloadSchema.options.map((item) => (
                  <option value={item} key={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
            <p>
              Choose up to three profiles. Benchmark coverage varies by workload
              and operating system.
            </p>
            {recommendationProfile.options.map((value, i) => (
              <label key={value} className="checkbox-label">
                <input
                  type="checkbox"
                  checked={profiles.includes(value)}
                  disabled={
                    profiles.includes(value)
                      ? profiles.length === 1
                      : profiles.length === 3
                  }
                  onChange={({ target }) =>
                    setProfiles((prior) =>
                      target.checked
                        ? [...prior, value]
                        : prior.filter((item) => item !== value),
                    )
                  }
                />
                {
                  [
                    "Economical",
                    "Balanced",
                    "Performance",
                    "Energy efficient",
                    "Upgrade focused",
                  ][i]
                }
              </label>
            ))}
            <Link href="/benchmarks">Inspect benchmark sources</Link>
          </details>
          <div className="compatibility-inputs">
            <label>
              Search scope
              <select
                value={scope}
                onChange={(event) =>
                  setScope(event.target.value as keyof typeof scopes)
                }
              >
                <option value="quick">Quick</option>
                <option value="standard">Standard</option>
                <option value="wider">Wider</option>
              </select>
            </label>
            <label>
              Estimated tax rate (%)
              <input
                value={tax}
                inputMode="decimal"
                onChange={({ target }) => setTax(target.value)}
                placeholder="Optional"
              />
            </label>
          </div>
          <details>
            <summary>Optimization weights</summary>
            <div className="compatibility-inputs">
              {Object.entries(objectives).map(([id, label]) => {
                const key = id as keyof typeof objectives;
                return (
                  <label key={id}>
                    {label}
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={displayedWeights[key] ?? 0}
                      onChange={({ target }) => {
                        const value = Number(target.value);
                        if (
                          Number.isInteger(value) &&
                          value >= 0 &&
                          value <= 100
                        )
                          setWeights({ ...displayedWeights, [key]: value });
                      }}
                    />
                  </label>
                );
              })}
            </div>
            <p className="muted">
              Only comparable evidence contributes. Unsupported weights remain
              visible in the report.
            </p>
          </details>
          <details>
            <summary>Owned quantities and locked parts</summary>
            <ul className="optimizer-lines">
              {draft.map(({ part, locked, quantity }) => (
                <li key={part.id}>
                  {part.name} × {quantity}
                  {locked || requirements.lockedComponentIds.includes(part.id)
                    ? " · Locked"
                    : ""}
                  {stock.some((item) => item.part.id === part.id)
                    ? ` · Owned: ${stock.find((item) => item.part.id === part.id)?.quantity}`
                    : ""}
                </li>
              ))}
            </ul>
            {owner && (
              <>
                {resumed.build && (
                  <p>
                    Working on {resumed.build.data.name}. Recorded spending
                    reduces the remaining acquisition budget.
                  </p>
                )}
                {inventoryError && <p>{inventoryError}</p>}
                {inventory?.inventory
                  .filter(({ data }) => Boolean(componentOf(data.hardware)))
                  .map((item) => {
                    const available = availableUnits(
                      item,
                      inventory.allocations,
                      resumed.build?.id,
                    );
                    const currentQuantity =
                      picked.find(({ id }) => id === item.id)?.quantity ?? 0;
                    return available > 0 ? (
                      <label key={item.id}>
                        {hardwareName(item.data.hardware)} · {available}{" "}
                        available
                        <input
                          type="number"
                          min={0}
                          max={available}
                          disabled={running}
                          value={currentQuantity}
                          onChange={({ target }) => {
                            const quantity = Number(target.value);
                            if (
                              Number.isInteger(quantity) &&
                              quantity >= 0 &&
                              quantity <= available
                            )
                              setPicked((previous) => [
                                ...previous.filter(({ id }) => id !== item.id),
                                ...(quantity
                                  ? [{ id: item.id, quantity }]
                                  : []),
                              ]);
                          }}
                        />
                      </label>
                    ) : null;
                  })}
                <p>
                  Selected units apply to this search. Save assignments
                  separately in <Link href="/inventory">My Hardware</Link>.
                </p>
              </>
            )}
            {!owner && !!stock.length && (
              <ul className="optimizer-lines">
                {stock.map(({ part, quantity }) => (
                  <li key={part.id}>
                    {part.name} × {quantity}{" "}
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        setStock((items) =>
                          items.filter((item) => item.part.id !== part.id),
                        )
                      }
                    >
                      Clear owned quantity
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            {!owner && (
              <form className="feature-form" onSubmit={saveOwned}>
                <div className="compatibility-inputs">
                  <label>
                    Owned part
                    <select name="component" required>
                      {draft.map(({ part }) => (
                        <option key={part.id} value={part.id}>
                          {part.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Owned quantity
                    <input
                      name="quantity"
                      type="number"
                      min={1}
                      max={16}
                      defaultValue={1}
                      required
                    />
                  </label>
                  <label>
                    Previously paid per unit
                    <input name="paid" inputMode="decimal" />
                  </label>
                  <label>
                    Known replacement cost per unit
                    <input name="replacement" inputMode="decimal" />
                  </label>
                </div>
                <div>
                  <Button
                    variant="outline"
                    type="submit"
                    disabled={!draft.length}
                  >
                    Confirm owned quantity
                  </Button>
                </div>
              </form>
            )}
            <Link href="/builder/manual">Open Manual Builder</Link>
          </details>
          <div className="draft-controls">
            <Button
              type="button"
              disabled={running || !catalog.length}
              onClick={() => void generate()}
            >
              Generate builds
            </Button>
            {running && (
              <Button type="button" variant="outline" onClick={cancel}>
                Cancel generation
              </Button>
            )}
          </div>
        </Card>
      )}
      <Card className="feature-card">
        <h2>Optimizer demonstration</h2>
        <p className="muted">
          Try the workflow with fictional components and prices.
        </p>
        <div className="draft-controls">
          <Button
            type="button"
            disabled={running}
            variant="outline"
            onClick={() => launch(demonstrationInput())}
          >
            Generate fictional builds
          </Button>
          {!requirements && running && (
            <Button type="button" variant="outline" onClick={cancel}>
              Cancel generation
            </Button>
          )}
        </div>
      </Card>
      {running && <p role="status">{progress}</p>}
      {message && (
        <p role="status">
          {message} <Link href="/builder/manual">Open Manual Builder</Link>
        </p>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {result && (
        <OptimizeResults
          result={result}
          showSave={owner}
          onApply={(build, change) => {
            setMessage("");
            setReview({
              build,
              change,
              expected: JSON.stringify(getManualDraft()),
            });
          }}
        />
      )}
      {review && (
        <Card className="feature-card optimizer-diagnostics">
          <h2>Review Manual Builder changes</h2>
          <Badge
            tone={review.build.eligibility === "verified" ? "green" : "amber"}
          >
            {review.build.eligibility === "verified"
              ? "Verified eligible"
              : "Provisional configuration"}
          </Badge>
          <ul className="optimizer-lines">
            {describeChanges(draft, review.build.draft).map(({ id, label }) => (
              <li key={id}>{label}</li>
            ))}
          </ul>
          {draftKey(draft) === review.build.key && (
            <p>The selected quantities match the current draft.</p>
          )}
          {draft.find(({ part }) => part.kind === "motherboard")?.part.id !==
            review.build.draft.find(({ part }) => part.kind === "motherboard")
              ?.part.id &&
            (settings.options.bios || settings.options.boardRevision) && (
              <p>
                Changing the motherboard clears the previous board revision and
                installed BIOS value.
              </p>
            )}
          <p>
            The optimizer rechecks evidence at apply time. Expired offers
            require refreshed or manually checked prices.
          </p>
          <div className="draft-controls">
            <Button type="button" onClick={() => void applyBuild()}>
              Confirm and apply configuration
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setReview(undefined)}
            >
              Cancel review
            </Button>
          </div>
        </Card>
      )}
      {preferences && (
        <OptimizerPrices
          owner={owner}
          settings={shopping}
          result={
            result?.candidates.some(({ illustrative }) => illustrative)
              ? undefined
              : result
          }
          candidates={catalog}
          preferences={preferences}
          addQuotes={addQuotes}
          refreshStatus={refreshStatus}
          reoptimize={() => void generate()}
        />
      )}
      <CatalogAttribution />
    </div>
  );
}

function describeChanges(current: Draft, next: Draft) {
  const removed = current.filter(
    ({ part }) => !next.some((item) => item.part.id === part.id),
  );
  const changes = next.map(({ part, quantity, locked }) => {
    const existing = current.find((item) => item.part.id === part.id);
    const replacement =
      !existing && part.kind !== "memory" && part.kind !== "storage"
        ? removed.findIndex((item) => item.part.kind === part.kind)
        : -1;
    const action = existing
      ? existing.quantity === quantity
        ? "Keep"
        : "Change quantity of"
      : replacement >= 0
        ? `Replace ${removed.splice(replacement, 1)[0].part.name} with`
        : "Add";
    return {
      id: part.id,
      label: `${action} ${part.name} × ${quantity}${locked ? " · Locked" : ""}`,
    };
  });
  return [
    ...changes,
    ...removed.map(({ part, quantity }) => ({
      id: part.id,
      label: `Remove ${part.name} × ${quantity}`,
    })),
  ];
}
