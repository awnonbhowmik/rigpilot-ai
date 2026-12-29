"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { ArrowRight, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  objectives,
  requirementImportance,
  type objectiveWeights,
} from "@/schemas/planning";
import { formatCents, parseDollarInput } from "@/lib/validation/money";
import { parseRequirements } from "@/lib/ai/deterministic";
import {
  confirmBrief,
  currentRows,
  reconciledReview,
  type Review,
} from "@/lib/ai/reconciliation";
import {
  fields,
  fieldKeys,
  requestText,
  providerOutputSchema,
  workstationExample,
  type Field,
  type Mode,
  type RequirementRow,
  type RequirementValue,
} from "@/lib/ai/requirements";
import { profiles, suggestedWeights, workloadNames } from "@/lib/ai/profiles";
import { geminiPrivacy, minimizeCloudInput } from "@/lib/ai/privacy";
import { getManualDraft } from "./draft-store";
import {
  getCompatibilitySettings,
  saveCompatibilitySettings,
  useCompatibilitySettings,
} from "./compatibility-store";
import { getRetailerPreferences } from "@/lib/retailers/preferences-store";
import {
  aiRequest,
  ProviderAvailability,
  useAiSettings,
} from "./ai-provider-settings";
import { RequirementEditor, formatRequirement } from "./requirement-editor";
import type { z } from "zod";
import type { BuildRequirements, UserPreferences } from "@/types/domain";
import { userPreferencesSchema } from "@/schemas/domain";
import {
  ownerRequest,
  type OwnerSettings,
} from "@/components/retailers/client";

const modeNames: Record<Mode, string> = {
  deterministic: "Rule-based interpretation",
  ollama: "Local Ollama",
  gemini: "Cloud Gemini",
};
const originNames: Record<RequirementRow["origin"], string> = {
  explicit: "Stated in request",
  derived: "Derived from request",
  ai: "AI suggestion",
  assumed: "Application assumption",
  confirmed: "Previously confirmed / structured input",
  edited: "Edited by you",
  unresolved: "Unresolved",
};

export function RequirementsForm({ owner = false }: { owner?: boolean }) {
  const { settings, error: providerError } = useAiSettings(owner);
  const [source, setSource] = useState<Mode>("deterministic");
  const [mode, setMode] = useState<Mode>("deterministic");
  const [text, setText] = useState("");
  const [review, setReview] = useState<Review>();
  const [rows, setRows] = useState<Partial<Record<Field, RequirementRow>>>({});
  const [decided, setDecided] = useState<Field[]>([]);
  const [additional, setAdditional] = useState<Field[]>([]);
  const [weights, setWeights] = useState<z.infer<typeof objectiveWeights>>({});
  const [cloudConsent, setCloudConsent] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [saved, setSaved] = useState("");
  const [baseline, setBaseline] = useState("");
  const [notes, setNotes] = useState("");
  const [profile, setProfile] = useState("");
  const controller = useRef<AbortController | undefined>(undefined);
  const latest = (
    retailers: UserPreferences,
    brief = getCompatibilitySettings(),
  ) => JSON.stringify({ brief, retailers });

  async function ownerPreferences(signal?: AbortSignal) {
    try {
      const saved = await ownerRequest<OwnerSettings>(
        "settings",
        undefined,
        signal,
      );
      return userPreferencesSchema.parse(saved.preferences);
    } catch {
      if (!signal?.aborted)
        setError(
          "Owner retailer settings are unavailable. Retry before applying purchase requirements.",
        );
      return undefined;
    }
  }
  const previous = useCompatibilitySettings();
  const activeFields = fieldKeys.options.filter(
    (key) => rows[key] || additional.includes(key) || review?.fields[key],
  );
  const pendingConflicts = review
    ? fieldKeys.options.filter(
        (key) => review.fields[key]?.choices.length && !decided.includes(key),
      )
    : [];

  async function begin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const body = requestText.safeParse(text);
    setSaved("");
    setError("");
    setWarning("");
    if (!body.success) {
      setError("Describe the PC you need in 3–1500 characters.");
      return;
    }
    const budget = String(data.get("budget") ?? "").trim();
    const parsedBudget = budget
      ? parseDollarInput(budget.replace(/^\$/, "").replaceAll(",", ""))
      : null;
    if (budget && !parsedBudget) {
      setError("Enter a positive maximum budget in USD.");
      return;
    }
    const explicit: RequirementRow[] = [];
    if (parsedBudget)
      explicit.push({
        field: "budget",
        value: parsedBudget,
        importance: "required",
        origin: "confirmed",
      });
    const primary = String(data.get("primary") ?? "");
    if (primary)
      explicit.push({
        field: "primary",
        value: primary,
        importance: "required",
        origin: "confirmed",
      });
    const secondary = data.getAll("secondary").map(String);
    if (secondary.length)
      explicit.push({
        field: "secondary",
        value: secondary,
        importance: "preferred",
        origin: "confirmed",
      });

    const parsed = parseRequirements(body.data);
    let actual: Mode = "deterministic";
    let result: z.infer<typeof providerOutputSchema> | undefined;
    const evidenceText =
      mode === "gemini" ? minimizeCloudInput(body.data) : body.data;
    if (mode === "gemini" && !cloudConsent) {
      setError(
        "Review the cloud disclosure and opt in to submit this request.",
      );
      return;
    }
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    if (owner) setPending(true);
    const prefs = owner
      ? await ownerPreferences(request.signal)
      : getRetailerPreferences();
    if (!prefs || request.signal.aborted) {
      if (!request.signal.aborted) setPending(false);
      return;
    }
    const current = getCompatibilitySettings();
    const currentVersion = latest(prefs, current);
    if (!current.requirements)
      setWarning(
        "This brief uses your current retailer settings for unspecified purchase requirements.",
      );
    if (mode !== "deterministic") {
      setPending(true);
      try {
        const response = await aiRequest<{ result: unknown }>("interpret", {
          method: "POST",
          signal: request.signal,
          body: JSON.stringify({
            provider: mode,
            request: body.data,
            consent: cloudConsent,
          }),
        });
        result = providerOutputSchema.parse(response.result);
        actual = mode;
      } catch (error) {
        if (request.signal.aborted) return;
        setWarning(
          `${error instanceof Error ? error.message : "Provider unavailable."} Showing the rule-based interpretation.`,
        );
      } finally {
        if (!request.signal.aborted) setPending(false);
      }
      if (request.signal.aborted) return;
    }
    setPending(false);
    const next = reconciledReview(
      parsed,
      current,
      explicit,
      result,
      evidenceText,
    );
    setReview(next);
    const initial = Object.fromEntries(
      Object.entries(next.fields).map(([key, item]) => [key, item.row]),
    ) as Partial<Record<Field, RequirementRow>>;
    setRows(initial);
    setNotes(body.data);
    setBaseline(currentVersion);
    setSource(actual);
    setDecided([]);
    setAdditional([
      ...(initial.budget || current.requirements?.budgetCents
        ? []
        : ["budget" as const]),
      ...(initial.primary || current.requirements?.workload
        ? []
        : ["primary" as const]),
    ]);
    setWeights(current.requirements?.planning?.objectives ?? {});
    setConfirmed(false);
  }

  async function revise() {
    const current = getCompatibilitySettings();
    const prior = current.requirements;
    if (!prior) return;
    const prefs = owner ? await ownerPreferences() : getRetailerPreferences();
    if (!prefs) return;
    const saved = currentRows(current);
    setReview({ fields: {}, issues: [], suggestions: [] });
    setRows(Object.fromEntries(saved.map((row) => [row.field, row])));
    setText(prior.notes);
    setNotes(prior.notes);
    setBaseline(latest(prefs));
    setWeights(prior.planning?.objectives ?? {});
    setDecided([]);
    setAdditional([]);
    setSource("deterministic");
    setConfirmed(false);
    setSaved("");
    setError("");
  }
  function change(
    field: Field,
    value: RequirementValue | undefined,
    explicitRow?: RequirementRow,
  ) {
    setRows((current) => ({
      ...current,
      [field]:
        value === undefined
          ? undefined
          : (explicitRow ?? {
              field,
              value,
              origin: "edited",
              importance: current[field]?.importance ?? "required",
            }),
    }));
    setDecided((current) =>
      current.includes(field) ? current : [...current, field],
    );
    setConfirmed(false);
    setSaved("");
  }
  function reset() {
    controller.current?.abort();
    setPending(false);
    setReview(undefined);
    setRows({});
    setText("");
    setError("");
    setWarning("");
    setSaved("");
    setConfirmed(false);
  }
  async function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!confirmed || pendingConflicts.length) {
      setError("Resolve the flagged values and confirm the reviewed brief.");
      return;
    }
    if (pending) return;
    if (owner) setPending(true);
    const prefs = owner ? await ownerPreferences() : getRetailerPreferences();
    setPending(false);
    if (!prefs) return;
    if (baseline !== latest(prefs)) {
      setError(
        "The saved settings changed. Interpret the request again or revise the current brief.",
      );
      return;
    }
    const result = confirmBrief({
      rows: Object.values(rows).filter((row): row is RequirementRow =>
        Boolean(row),
      ),
      previous: getCompatibilitySettings(),
      draft: getManualDraft(),
      preferences: prefs,
      notes,
      weights,
    });
    if (!result.settings) {
      setError(result.error);
      return;
    }
    const store = saveCompatibilitySettings(result.settings);
    if (store.error) {
      setError(store.error);
      return;
    }
    setBaseline(latest(prefs));
    setSaved(
      store.persisted
        ? "Build brief applied to the Manual Builder."
        : "Build brief applied for this session.",
    );
  }
  const secondary = rows.secondary?.value;
  const profileWeights = suggestedWeights(
    [
      rows.primary?.value,
      ...(Array.isArray(secondary) ? secondary : []),
    ].filter(
      (value): value is BuildRequirements["workload"] =>
        typeof value === "string" && Object.hasOwn(workloadNames, value),
    ),
    Array.isArray(rows.objective?.value)
      ? rows.objective.value.filter((value): value is keyof typeof objectives =>
          Object.hasOwn(objectives, value),
        )
      : [],
    profile ? [profile] : [],
  );
  const currentBudget =
    rows.budget?.value ?? previous.requirements?.budgetCents;

  return (
    <div className="ai-workspace">
      <Card className="feature-card">
        <h2>
          <Sparkles size={19} /> Describe your build
        </h2>
        <form className="feature-form" onSubmit={begin}>
          <label>
            What do you need this PC to do?
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              name="notes"
              rows={6}
              maxLength={1500}
              minLength={3}
              required
              placeholder="Describe your budget, workloads, displays and hardware priorities."
            />
          </label>
          <div className="draft-controls">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setText(workstationExample)}
            >
              Use workstation example
            </Button>
            <label>
              Other build presets{" "}
              <select
                defaultValue=""
                onChange={(event) => {
                  if (event.target.value) setText(event.target.value);
                  event.target.value = "";
                }}
              >
                <option value="">Choose a starting brief</option>
                <option value="An office PC under $500 for web and documents on Windows. Use 16 GB RAM, a 500 GB SSD, integrated graphics, one monitor and a compact case.">
                  Office PC
                </option>
                <option value="A gaming PC under $850 for 1080p gaming on Windows. Use 32 GB RAM, a 1 TB SSD, a dedicated GPU and one monitor.">
                  1080p gaming PC
                </option>
                <option value="A Linux CUDA workstation under $1100 with 64 GB RAM, a 1 TB SSD, a dedicated NVIDIA GPU and two monitors. Prefer energy efficiency.">
                  CUDA workstation
                </option>
                <option value="A compact Linux home NAS under $650, with 16 GB RAM, two 4 TB drives, a small boot SSD, integrated graphics and low idle power.">
                  Home NAS
                </option>
              </select>
            </label>
            <Button type="button" size="sm" variant="ghost" onClick={reset}>
              Reset interpretation
            </Button>
            {previous.requirements && (
              <Button type="button" size="sm" variant="ghost" onClick={revise}>
                Revise saved brief
              </Button>
            )}
          </div>
          <div className="form-columns">
            <label>
              Budget (USD)
              <input
                name="budget"
                inputMode="decimal"
                maxLength={20}
                placeholder="Optional ceiling"
              />
            </label>
            <label>
              Primary workload
              <select name="primary">
                <option value="">Infer from request</option>
                {Object.entries(workloadNames).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <details>
            <summary>Choose secondary workloads</summary>
            <fieldset className="ai-inline-choices">
              <legend>Secondary workloads</legend>
              {Object.entries(workloadNames).map(([value, label]) => (
                <label className="checkbox-label" key={value}>
                  <input type="checkbox" name="secondary" value={value} />{" "}
                  {label}
                </label>
              ))}
            </fieldset>
          </details>
          <label>
            Interpretation provider
            <select
              value={mode}
              onChange={(event) => {
                const choice = event.target.value as Mode;
                if (Object.hasOwn(modeNames, choice)) {
                  setMode(choice);
                  setCloudConsent(false);
                }
              }}
            >
              <option value="deterministic">{modeNames.deterministic}</option>
              <option value="ollama" disabled={!settings?.ollama.available}>
                {modeNames.ollama}
              </option>
              <option value="gemini" disabled={!settings?.gemini.available}>
                {modeNames.gemini}
              </option>
            </select>
          </label>
          <ProviderAvailability settings={settings} />
          {settings?.gemini.quota && (
            <p className="muted">
              {Math.max(
                0,
                settings.gemini.quota.usage.day.limit -
                  settings.gemini.quota.usage.day.used,
              )}{" "}
              cloud requests remaining today.
            </p>
          )}
          {providerError && <p role="status">{providerError}</p>}
          {mode === "gemini" && (
            <div className="feature-output">
              <p>
                {geminiPrivacy}{" "}
                <a href="https://aistudio.google.com/docs/terms">
                  Google API terms
                </a>
                .
              </p>
              {requestText.safeParse(text).success && (
                <details>
                  <summary>Review cloud data</summary>
                  <pre className="compatibility-specs">
                    {minimizeCloudInput(text)}
                  </pre>
                </details>
              )}
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={cloudConsent}
                  onChange={(event) => setCloudConsent(event.target.checked)}
                />{" "}
                Send this minimized request to Gemini
              </label>
            </div>
          )}
          <div>
            <Button type="submit" disabled={pending}>
              {pending
                ? "Interpreting requirements…"
                : "Interpret Requirements"}{" "}
              <ArrowRight size={17} />
            </Button>
          </div>
        </form>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {warning && <p role="status">{warning}</p>}
      </Card>
      {review && (
        <Card className="feature-card">
          <h2>Review build brief</h2>
          <div className="compatibility-overview">
            <Badge tone="accent">{modeNames[source]}</Badge>
            {typeof currentBudget === "number" && (
              <strong>{formatCents(currentBudget)} maximum</strong>
            )}
          </div>
          <form className="feature-form" onSubmit={apply}>
            {!!review.issues.length && (
              <section className="feature-output">
                <h3>Questions and differences</h3>
                <ul>
                  {review.issues.map(({ message }) => (
                    <li key={message}>{message}</li>
                  ))}
                </ul>
              </section>
            )}
            {!!review.suggestions.length && (
              <section className="feature-output">
                <h3>AI suggestions</h3>
                <ul>
                  {review.suggestions.map((suggestion, index) => (
                    <li key={index}>
                      {fields[suggestion.field].name} ·{" "}
                      {formatRequirement(suggestion.field, suggestion.value)}
                      <Button
                        variant="outline"
                        size="sm"
                        type="button"
                        disabled={rows[suggestion.field]?.origin === "ai"}
                        onClick={() =>
                          change(suggestion.field, suggestion.value, suggestion)
                        }
                      >
                        Include suggestion
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <div className="ai-review-grid">
              {activeFields.map((field) => {
                const row = rows[field];
                const choices = review.fields[field]?.choices ?? [];
                return (
                  <section
                    className="ai-field"
                    key={field}
                    aria-label={fields[field].name}
                  >
                    <RequirementEditor
                      field={field}
                      row={row}
                      onChange={(value) => change(field, value)}
                    />
                    {row && (
                      <>
                        <label>
                          Importance for {fields[field].name.toLowerCase()}
                          <select
                            value={row.importance}
                            onChange={(event) => {
                              const value = requirementImportance.safeParse(
                                event.target.value,
                              );
                              if (value.success)
                                change(field, row.value, {
                                  ...row,
                                  importance: value.data,
                                  origin: "edited",
                                });
                            }}
                          >
                            <option value="required">Required</option>
                            <option value="preferred">Preferred</option>
                            <option value="optional">Optional</option>
                          </select>
                        </label>
                        <p className="muted">
                          {originNames[row.origin]}
                          {row.phrase && (
                            <>
                              {" "}
                              · <q>{row.phrase}</q>
                            </>
                          )}
                        </p>
                      </>
                    )}
                    {!!choices.length && (
                      <label>
                        Resolve {fields[field].name.toLowerCase()}
                        <select
                          value={decided.includes(field) ? "reviewed" : ""}
                          onChange={(event) => {
                            const selected =
                              choices[Number(event.target.value)];
                            if (selected)
                              change(field, selected.value, {
                                ...selected,
                                origin: "edited",
                              });
                          }}
                        >
                          <option value="" disabled>
                            Choose a value
                          </option>
                          {decided.includes(field) && (
                            <option value="reviewed">
                              Reviewed current value
                            </option>
                          )}
                          {choices.map((choice, index) => (
                            <option key={index} value={index}>
                              {formatRequirement(field, choice.value)} ·{" "}
                              {originNames[choice.origin]} · {choice.importance}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </section>
                );
              })}
            </div>
            <label>
              Add a requirement
              <select
                value=""
                onChange={(event) => {
                  const key = event.target.value as Field;
                  if (Object.hasOwn(fields, key))
                    setAdditional((items) => [...new Set([...items, key])]);
                }}
              >
                <option value="">Choose a field</option>
                {fieldKeys.options
                  .filter((key) => !activeFields.includes(key))
                  .map((key) => (
                    <option key={key} value={key}>
                      {fields[key].name}
                    </option>
                  ))}
              </select>
            </label>
            <details>
              <summary>Optimization priorities</summary>
              <div className="feature-form">
                <label>
                  Workload profile
                  <select
                    value={profile}
                    onChange={(event) => setProfile(event.target.value)}
                  >
                    <option value="">Use the interpreted workloads</option>
                    {Object.entries(profiles).map(([id, profile]) => (
                      <option key={id} value={id}>
                        {profile.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div>
                  <Button
                    size="sm"
                    variant="outline"
                    type="button"
                    onClick={() => {
                      setWeights(profileWeights);
                      setConfirmed(false);
                    }}
                  >
                    Use suggested weights
                  </Button>
                </div>
                <div className="compatibility-inputs">
                  {Object.entries(objectives).map(([key, name]) => (
                    <label key={key}>
                      {name}
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={1}
                        value={weights[key as keyof typeof objectives] ?? ""}
                        onChange={(event) => {
                          setWeights((current) => ({
                            ...current,
                            [key]: Number(event.target.value),
                          }));
                          setConfirmed(false);
                        }}
                      />
                    </label>
                  ))}
                </div>
                <p className="muted">
                  Catalog capacities and dimensions are available where
                  recorded. Performance, noise, energy use and long-term costs
                  need benchmark or operating evidence.
                </p>
              </div>
            </details>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
              />{" "}
              I reviewed the brief and any remaining uncertainties
            </label>
            <div>
              <Button
                type="submit"
                disabled={pending || pendingConflicts.length > 0 || !confirmed}
              >
                Apply to Build
              </Button>
            </div>
            {saved && (
              <div>
                <p role="status">{saved}</p>
                <div className="draft-controls">
                  <Button asChild>
                    <Link href="/optimizer">Generate builds</Link>
                  </Button>
                  <Link href="/compatibility">Open Compatibility Checker</Link>
                </div>
              </div>
            )}
          </form>
        </Card>
      )}
    </div>
  );
}
