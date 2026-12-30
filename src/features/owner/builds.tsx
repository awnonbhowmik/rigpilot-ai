"use client";

import { AccessoryVisual, PartVisual } from "@/features/catalog/part-visual";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useManualDraft } from "@/features/builder/draft-store";
import { useCompatibilitySettings } from "@/features/compatibility/compatibility-store";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { compatibilityEngine } from "@/features/compatibility/model/engine";
import { plannedAccessories } from "@/lib/hardware/accessories";
import { buildBudget } from "@/features/owner/model/accounting";
import {
  buildData,
  buildStatus,
  hardwareName,
  type BuildData,
  type SavedBuild,
} from "@/features/owner/model/model";
import {
  categoryLabels,
  componentKinds,
} from "@/features/catalog/model/categories";
import { trackingRequest, useTracking, type Tracking } from "./client";
import {
  activateBuild,
  closePrivateBuild,
  stageBuild,
  usePrivateBuild,
} from "./session";
import {
  choices,
  currency,
  displayMoney,
  dollars,
  Feedback,
  parseForm,
  value,
} from "./shared";

export function DraftSaveButton({
  draft,
  label = "Save as build",
}: {
  draft?: BuildData["draft"];
  label?: string;
}) {
  const current = useManualDraft();
  const settings = useCompatibilitySettings();
  const { build } = usePrivateBuild();
  const router = useRouter();
  return (
    <div className="draft-controls">
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          stageBuild(draft ?? current, settings);
          router.push("/builds");
        }}
      >
        {build ? "Review save to My Builds" : label}
      </Button>
      {build && (
        <Button type="button" variant="outline" onClick={closePrivateBuild}>
          Close private draft
        </Button>
      )}
    </div>
  );
}

export function MyBuilds() {
  const state = useTracking();
  const { build: active, staged } = usePrivateBuild();
  const [edited, setEdited] = useState<SavedBuild>();
  const [showNew, setShowNew] = useState(false);
  const [local, setLocal] = useState("");
  const [viewed, setViewed] = useState("");
  const [revisions, setRevisions] = useState<
    { revision: number; updatedAt: string; data: BuildData }[]
  >([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [confirm, setConfirm] = useState("");
  const draft = useManualDraft();
  const settings = useCompatibilitySettings();
  const router = useRouter();
  const current = state.value;
  const activeCurrent = current?.builds.find(({ id }) => id === active?.id);
  const seedEdit = staged && active && !edited && !showNew ? active : edited;
  const snapshot =
    seedEdit?.data ??
    staged ??
    ({
      name: "",
      description: "",
      status: "planning",
      draft,
      settings,
      evidenceVersion: compatibilityEngine.evidenceVersion,
      estimates: [],
    } satisfies BuildData);
  const [lastSavedStage, setLastSavedStage] = useState<BuildData>();
  const openForm =
    showNew ||
    Boolean(seedEdit) ||
    (staged !== undefined && staged !== lastSavedStage);
  const compared =
    current?.builds.filter(({ id }) => selected.includes(id)) ?? [];

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLocal("");
    const form = new FormData(event.currentTarget);
    try {
      const useDraft = form.has("copyDraft") || !seedEdit;
      const fresh = useDraft ? (staged ?? { draft, settings }) : snapshot;
      const unlock = form.getAll("unlock").map(String);
      const nextDraft = fresh.draft.map((item) => ({
        ...item,
        locked:
          !unlock.includes(item.part.id) &&
          (item.locked ||
            fresh.settings.requirements?.lockedComponentIds.includes(
              item.part.id,
            ) === true),
      }));
      const requirements = fresh.settings.requirements;
      const budget = currency(form, "budget");
      const nextSettings = {
        ...fresh.settings,
        requirements: requirements
          ? {
              ...requirements,
              budgetCents: budget ?? requirements.budgetCents,
              lockedComponentIds: requirements.lockedComponentIds.filter(
                (id) => !unlock.includes(id),
              ),
            }
          : budget
            ? {
                budgetCents: budget,
                workload: "general",
                operatingSystem: "either",
                notes: value(form, "description") || "Manually planned build",
                lockedComponentIds: [],
                preferences: (await import("@/config/retailers"))
                  .defaultRetailerPreferences,
              }
            : undefined,
      };
      const estimates = nextDraft.flatMap(({ part }) => {
        const itemCents = currency(form, `item-${part.id}`);
        return itemCents == null
          ? snapshot.estimates.filter(
              ({ componentId }) => componentId === part.id,
            )
          : [
              {
                componentId: part.id,
                source: "owner" as const,
                itemCents,
                shippingCents: currency(form, `ship-${part.id}`, null) ?? null,
                taxCents: currency(form, `tax-${part.id}`, null) ?? null,
                observedAt: new Date().toISOString(),
              },
            ];
      });
      const data = parseForm(buildData, {
        ...snapshot,
        draft: nextDraft,
        settings: nextSettings,
        estimates,
        name: value(form, "name"),
        description: value(form, "description"),
        status: value(form, "status"),
        evidenceVersion: useDraft
          ? compatibilityEngine.evidenceVersion
          : snapshot.evidenceVersion,
      });
      const ok = await state.perform(
        {
          op: "save-build",
          id: seedEdit?.id ?? crypto.randomUUID(),
          expected: seedEdit?.revision,
          data,
          unlock,
        },
        "Build revision saved.",
      );
      if (ok) {
        setLastSavedStage(staged);
        setShowNew(false);
        setEdited(undefined);
        if (seedEdit?.id === active?.id) closePrivateBuild();
      }
    } catch (failure) {
      setLocal(
        failure instanceof Error
          ? failure.message
          : "Could not save the build.",
      );
    }
  }
  async function showHistory(id: string) {
    setLocal("");
    try {
      const rows = await trackingRequest<typeof revisions>(
        `view=history&id=${id}`,
      );
      setViewed(id);
      setRevisions(rows);
    } catch (failure) {
      setLocal(
        failure instanceof Error
          ? failure.message
          : "Could not load build history.",
      );
    }
  }
  function resume(build: SavedBuild, href: string) {
    if (!current) return;
    setLocal("");
    try {
      activateBuild(build, current);
      router.push(href);
    } catch (failure) {
      setLocal(
        failure instanceof Error
          ? failure.message
          : "Could not resume the build.",
      );
    }
  }
  const displayedDraft = staged?.draft ?? (seedEdit ? snapshot.draft : draft);
  return (
    <div className="tracking-stack">
      <Feedback state={state} local={local} />
      {activeCurrent && (
        <Card className="feature-card">
          <h2>Working on {activeCurrent.data.name}</h2>
          <p>
            Changes in the builder stay in this tab until saved as a revision.
          </p>
        </Card>
      )}
      {current && (
        <>
          <div className="draft-controls">
            <Button
              type="button"
              onClick={() => {
                setEdited(undefined);
                setShowNew(true);
              }}
            >
              New saved build
            </Button>
            <Button asChild variant="outline">
              <Link href="/builder">Open AI Builder</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/workspace-data">Export or import</Link>
            </Button>
          </div>
          {openForm && (
            <Card className="feature-card">
              <h2>{seedEdit ? "Save build revision" : "Create saved build"}</h2>
              <form
                key={seedEdit?.id ?? "new"}
                className="feature-form"
                onSubmit={(event) => void save(event)}
              >
                <div className="compatibility-inputs">
                  <label>
                    Build name
                    <input
                      name="name"
                      required
                      maxLength={160}
                      defaultValue={snapshot.name}
                    />
                  </label>
                  <label>
                    Status
                    <select name="status" defaultValue={snapshot.status}>
                      {choices(buildStatus.options)}
                    </select>
                  </label>
                  <label>
                    Confirmed budget in USD
                    <input
                      name="budget"
                      inputMode="decimal"
                      defaultValue={dollars(
                        snapshot.settings.requirements?.budgetCents,
                      )}
                    />
                  </label>
                </div>
                <label>
                  Description
                  <textarea
                    name="description"
                    maxLength={1600}
                    defaultValue={snapshot.description}
                  />
                </label>
                {seedEdit && (
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      name="copyDraft"
                      defaultChecked={Boolean(staged)}
                    />{" "}
                    Save current builder parts and settings with this revision
                  </label>
                )}
                {!!snapshot.draft.filter(({ locked }) => locked).length && (
                  <details>
                    <summary>Unlock a selected snapshot</summary>
                    {snapshot.draft
                      .filter(({ locked }) => locked)
                      .map(({ part }) => (
                        <label key={part.id} className="checkbox-label">
                          <input
                            type="checkbox"
                            name="unlock"
                            value={part.id}
                          />{" "}
                          Unlock {part.name}
                        </label>
                      ))}
                  </details>
                )}
                {!!displayedDraft.length && (
                  <details>
                    <summary>Checked cost estimates per unit</summary>
                    {displayedDraft.map(({ part }) => {
                      const estimate = snapshot.estimates.find(
                        ({ componentId }) => componentId === part.id,
                      );
                      return (
                        <fieldset key={part.id}>
                          <legend>{part.name}</legend>
                          <div className="compatibility-inputs">
                            <label>
                              Item USD
                              <input
                                name={`item-${part.id}`}
                                defaultValue={dollars(estimate?.itemCents)}
                                inputMode="decimal"
                              />
                            </label>
                            <label>
                              Shipping USD
                              <input
                                name={`ship-${part.id}`}
                                defaultValue={dollars(estimate?.shippingCents)}
                                inputMode="decimal"
                              />
                            </label>
                            <label>
                              Tax USD
                              <input
                                name={`tax-${part.id}`}
                                defaultValue={dollars(estimate?.taxCents)}
                                inputMode="decimal"
                              />
                            </label>
                          </div>
                        </fieldset>
                      );
                    })}
                  </details>
                )}
                <div className="draft-controls">
                  <Button type="submit" disabled={state.busy}>
                    Save build
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setEdited(undefined);
                      setShowNew(false);
                      setLastSavedStage(staged);
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            </Card>
          )}
          {!current.builds.length && (
            <Card className="feature-card">
              <h2>No saved builds</h2>
              <p>Start in AI Builder or save the current draft.</p>
            </Card>
          )}
          {current.builds.map((build) => {
            const budget = buildBudget(build, current);
            return (
              <Card key={build.id} className="feature-card">
                <h2>{build.data.name}</h2>
                <p>
                  {build.data.status} · Revision {build.revision} · Evidence{" "}
                  {build.data.evidenceVersion}
                </p>
                {build.data.description && <p>{build.data.description}</p>}
                <dl className="detail-list">
                  <div>
                    <dt>Original budget</dt>
                    <dd>
                      {budget.exclusive ? "Under " : ""}
                      {displayMoney(budget.originalCeiling)}
                    </dd>
                  </div>
                  <div>
                    <dt>Actual spending</dt>
                    <dd>{displayMoney(budget.spentCents)}</dd>
                  </div>
                  <div>
                    <dt>Outstanding planned</dt>
                    <dd>{displayMoney(budget.outstandingPlannedCents)}</dd>
                  </div>
                  <div>
                    <dt>Known remaining estimate</dt>
                    <dd>{displayMoney(budget.knownRemainingCents)}</dd>
                  </div>
                  <div>
                    <dt>Remaining budget</dt>
                    <dd>{displayMoney(budget.remainingCents)}</dd>
                  </div>
                  <div>
                    <dt>Projected total</dt>
                    <dd>
                      {displayMoney(budget.projectedCents)} · {budget.unpriced}{" "}
                      unpriced units
                    </dd>
                  </div>
                  <div>
                    <dt>Known budget excess</dt>
                    <dd>{displayMoney(budget.excessCents)}</dd>
                  </div>
                  <div>
                    <dt>Progress</dt>
                    <dd>
                      {budget.purchasedPercent}% purchased ·{" "}
                      {budget.completePercent}% available for assembly
                    </dd>
                  </div>
                </dl>
                <details>
                  <summary>Selected parts and assigned inventory</summary>
                  <ul>
                    {build.data.draft.map(({ part, quantity, locked }) => (
                      <li key={part.id} className="hardware-inline">
                        <PartVisual kind={part.kind} part={part} compact />
                        <span>
                          {quantity} × {part.name}
                          {locked ? " · Locked" : ""}
                        </span>
                      </li>
                    ))}
                    {plannedAccessories(build.data.settings.options).map(
                      ({ part, quantity, owned }) => (
                        <li key={part.id} className="hardware-inline">
                          <AccessoryVisual part={part} compact />
                          <span>
                            {quantity} × {part.name}
                            {owned ? ` · ${owned} marked owned` : ""}
                          </span>
                        </li>
                      ),
                    )}
                    {current.allocations
                      .filter(({ buildId }) => buildId === build.id)
                      .map(({ inventoryId, quantity }) => {
                        const stock = current.inventory.find(
                          ({ id }) => id === inventoryId,
                        );
                        return (
                          stock && (
                            <li key={inventoryId}>
                              {quantity} × {hardwareName(stock.data.hardware)} ·
                              Owned allocation
                            </li>
                          )
                        );
                      })}
                  </ul>
                </details>
                <div className="draft-controls">
                  <Button
                    type="button"
                    onClick={() => resume(build, "/builder/manual")}
                  >
                    Resume in Manual Builder
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => resume(build, "/builder/shopping")}
                  >
                    Shopping Plan
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => resume(build, "/optimizer")}
                  >
                    Optimize with inventory
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setEdited(build);
                      setShowNew(false);
                    }}
                  >
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={state.busy}
                    onClick={() =>
                      void state.perform(
                        {
                          op: "duplicate-build",
                          id: build.id,
                          newId: crypto.randomUUID(),
                        },
                        "Build duplicated.",
                      )
                    }
                  >
                    Duplicate
                  </Button>
                  {build.data.status !== "archived" && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={state.busy}
                      onClick={() =>
                        void state.perform(
                          {
                            op: "save-build",
                            id: build.id,
                            expected: build.revision,
                            data: { ...build.data, status: "archived" },
                          },
                          "Build archived.",
                        )
                      }
                    >
                      Archive
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void showHistory(build.id)}
                  >
                    Revision history
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    aria-pressed={selected.includes(build.id)}
                    onClick={() =>
                      setSelected((prior) =>
                        prior.includes(build.id)
                          ? prior.filter((id) => id !== build.id)
                          : [...prior, build.id].slice(-3),
                      )
                    }
                  >
                    Compare saved build
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setConfirm(build.id)}
                  >
                    Delete
                  </Button>
                </div>
                {confirm === build.id && (
                  <div>
                    <p>
                      Delete this build, its revisions, and assignments?
                      Purchase records will stay in the ledger.
                    </p>
                    <div className="draft-controls">
                      <Button
                        type="button"
                        disabled={state.busy}
                        onClick={async () => {
                          if (
                            await state.perform(
                              {
                                op: "delete-build",
                                id: build.id,
                                expected: build.revision,
                                confirm: true,
                              },
                              "Build deleted.",
                            )
                          ) {
                            if (build.id === active?.id) closePrivateBuild();
                            setConfirm("");
                          }
                        }}
                      >
                        Confirm deletion
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setConfirm("")}
                      >
                        Cancel deletion
                      </Button>
                    </div>
                  </div>
                )}
                {viewed === build.id && (
                  <ul>
                    {revisions.map(({ revision, updatedAt, data }) => (
                      <li key={revision}>
                        <details>
                          <summary>
                            Revision {revision} · {updatedAt.slice(0, 10)} ·{" "}
                            {data.name}
                          </summary>
                          <p>
                            {data.status} · Compatibility evidence{" "}
                            {data.evidenceVersion}
                          </p>
                          <ul>
                            {data.draft.map(({ part, quantity, locked }) => (
                              <li key={part.id} className="hardware-inline">
                                <PartVisual
                                  kind={part.kind}
                                  part={part}
                                  compact
                                />
                                <span>
                                  {part.name} × {quantity}
                                  {locked ? " · Locked" : ""}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </details>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            );
          })}
          <SavedComparison builds={compared} state={state} />
        </>
      )}
    </div>
  );
}

export function SavedComparison({
  builds,
  state,
}: {
  builds: SavedBuild[];
  state: Tracking;
}) {
  if (builds.length < 2 || !state.value) return null;
  const current = state.value;
  return (
    <Card className="feature-card">
      <h2>Compare saved builds</h2>
      <div
        className="optimizer-table-wrap"
        role="region"
        tabIndex={0}
        aria-label="Saved build comparison"
      >
        <table className="optimizer-table">
          <caption>Saved configurations</caption>
          <thead>
            <tr>
              <th scope="col">Attribute</th>
              {builds.map(({ id, data }) => (
                <th scope="col" key={id}>
                  {data.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {componentKinds.map((kind) => (
              <tr key={kind}>
                <th scope="row">{categoryLabels[kind]}</th>
                {builds.map(({ id, data }) => (
                  <td key={id}>
                    {data.draft.some(({ part }) => part.kind === kind) ? (
                      <ul className="hardware-mini-list">
                        {data.draft
                          .filter(({ part }) => part.kind === kind)
                          .map(({ part, quantity }) => (
                            <li className="hardware-inline" key={part.id}>
                              <PartVisual kind={kind} part={part} compact />
                              <span>
                                {quantity} × {part.name}
                              </span>
                            </li>
                          ))}
                      </ul>
                    ) : (
                      "Unselected"
                    )}
                  </td>
                ))}
              </tr>
            ))}
            {["spentCents", "remainingCents", "projectedCents"].map(
              (item, index) => (
                <tr key={item}>
                  <th scope="row">
                    {
                      [
                        "Actual spending",
                        "Remaining budget",
                        "Projected total",
                      ][index]
                    }
                  </th>
                  {builds.map((build) => (
                    <td key={build.id}>
                      {displayMoney(
                        buildBudget(build, current)[
                          item as
                            "spentCents" | "remainingCents" | "projectedCents"
                        ],
                      )}
                    </td>
                  ))}
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
