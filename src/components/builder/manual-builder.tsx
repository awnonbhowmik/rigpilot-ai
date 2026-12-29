"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { LockKeyhole, Plus, Search, Trash2, UnlockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SourceBadge } from "@/components/catalog/source-info";
import { PartVisual } from "@/components/catalog/part-visual";
import { BuildSummary } from "@/components/catalog/build-summary";
import { catalogURL } from "@/lib/catalog/links";
import { keySpecs } from "@/lib/catalog/discovery";
import { SpecList } from "@/components/catalog/spec-list";
import { categoryLabels, componentKinds } from "@/lib/catalog/categories";
import { quantityLimit, type DraftAction } from "@/lib/catalog/draft";
import { AppliedOptimizationCosts } from "@/components/optimizer/applied-costs";
import { DraftSaveButton } from "@/components/tracking/builds";
import { CustomPartForm } from "./custom-part-form";
import { useManualDraft, updateManualDraft } from "./draft-store";
import {
  CompatibilityBadge,
  CompatibilityFindings,
  useCompatibilityReport,
} from "./manual-compatibility";
import { CompatibilityOptions } from "./compatibility-options";
import {
  saveCompatibilitySettings,
  useCompatibilitySettings,
} from "./compatibility-store";
import { parseDollarInput } from "@/lib/validation/money";
import { defaultRetailerPreferences } from "@/config/retailers";
import { usePrivateBuild } from "@/components/tracking/session";
import { replacements } from "@/lib/compatibility/recommendations";
import type { Component } from "@/types/domain";
import {
  BuildPricing,
  PartPrice,
  useOwnerPricing,
} from "@/components/retailers/manual-pricing";

export function ManualBuilder({
  owner = false,
  sample = [],
}: {
  owner?: boolean;
  sample?: Component[];
}) {
  const draft = useManualDraft();
  const pricing = useOwnerPricing(owner);
  const report = useCompatibilityReport(draft);
  const settings = useCompatibilitySettings();
  const { stock } = usePrivateBuild();
  const [editing, setEditing] = useState<Component>();
  const suggestions = useMemo(
    () =>
      new Map(
        draft
          .filter(({ part }) =>
            report.checks.some(
              (check) =>
                check.affected.includes(part.id) &&
                check.status === "incompatible",
            ),
          )
          .map(({ part }) => [
            part.id,
            replacements({ draft, ...settings }, part, sample),
          ]),
      ),
    [draft, report, sample, settings],
  );
  const [message, setMessage] = useState("");
  const empty = componentKinds.filter(
    (kind) => !draft.some(({ part }) => part.kind === kind),
  );
  function apply(action: DraftAction) {
    const result = updateManualDraft(action);
    setMessage(
      result.error ??
        (result.persisted
          ? ""
          : "Browser storage is unavailable. Changes will last for this session."),
    );
  }

  return (
    <>
      {owner && <DraftSaveButton />}
      <div className="draft-summary">
        <p>
          <strong>
            {componentKinds.length - empty.length} of {componentKinds.length}
          </strong>{" "}
          categories selected
        </p>
        {!owner && (
          <p className="muted">
            Pricing unavailable until retailer offers are available.
          </p>
        )}
        <form
          className="builder-budget-entry"
          key={settings.requirements?.budgetCents ?? "none"}
          onSubmit={(event) => {
            event.preventDefault();
            const amount = parseDollarInput(
              String(new FormData(event.currentTarget).get("budget") ?? ""),
            );
            if (amount === null || amount <= 0) {
              setMessage("Enter a positive budget in USD.");
              return;
            }
            const result = saveCompatibilitySettings({
              requirements: {
                workload: "general",
                operatingSystem: "either",
                notes: "Manual build budget",
                lockedComponentIds: [],
                preferences: defaultRetailerPreferences,
                ...settings.requirements,
                budgetCents: amount,
              },
            });
            setMessage(result.error ?? "");
          }}
        >
          <label>
            Budget (USD)
            <input
              name="budget"
              inputMode="decimal"
              type="text"
              placeholder="800"
              defaultValue={
                settings.requirements
                  ? String(settings.requirements.budgetCents / 100)
                  : ""
              }
            />
          </label>
          <Button type="submit" variant="outline" size="sm">
            Set budget
          </Button>
        </form>
      </div>
      {message && (
        <p className="form-error draft-message" role="alert">
          {message}
        </p>
      )}
      <div className="manual-workspace">
        <div className="draft-grid manual-component-rows">
          {(
            [
              "cpu",
              "cooling",
              "motherboard",
              "memory",
              "storage",
              "gpu",
              "case",
              "psu",
            ] as const
          ).map((kind) => {
            const entries = draft.filter(({ part }) => part.kind === kind);
            const max = quantityLimit(kind);
            const total = entries.reduce(
              (result, { quantity }) => result + quantity,
              0,
            );
            return (
              <Card
                className="feature-card draft-category"
                key={kind}
                aria-label={categoryLabels[kind]}
              >
                <div className="draft-card-title">
                  <h2>{categoryLabels[kind]}</h2>
                  <Button asChild size="sm" variant="outline">
                    <Link
                      prefetch={false}
                      href={catalogURL({
                        kind,
                        pick: entries.length && max === 1 ? "replace" : "add",
                        replace:
                          entries.length && max === 1
                            ? entries[0].part.id
                            : undefined,
                      })}
                    >
                      <Search size={14} />{" "}
                      {entries.length && max === 1
                        ? "Change component"
                        : entries.length
                          ? "Add another"
                          : "Choose Component"}
                    </Link>
                  </Button>
                </div>
                {entries.length === 0 ? (
                  <p className="muted">
                    <Plus size={14} /> No part selected
                  </p>
                ) : (
                  <ul className="draft-items">
                    {entries.map(({ part, quantity, locked }) => (
                      <li key={part.id}>
                        <div className="draft-item-heading manual-part-heading">
                          <PartVisual kind={kind} part={part} compact />
                          <div>
                            <strong>{part.name}</strong>
                            <p className="muted">
                              {keySpecs(part).join(" · ")}
                            </p>
                            <SourceBadge part={part} />
                          </div>
                        </div>
                        {stock.some((item) => item.part.id === part.id) && (
                          <p className="muted">
                            {Math.min(
                              quantity,
                              stock.find((item) => item.part.id === part.id)
                                ?.quantity ?? 0,
                            )}{" "}
                            owned
                          </p>
                        )}
                        <div className="draft-controls">
                          {(() => {
                            const matches = report.checks.filter((check) =>
                              check.affected.includes(part.id),
                            );
                            const finding =
                              matches.find(
                                (check) => check.status === "incompatible",
                              ) ??
                              matches.find((check) => check.blocksCompletion) ??
                              matches.find(
                                (check) => check.status === "warning",
                              ) ??
                              matches.find(
                                (check) => check.status === "verified",
                              );
                            return (
                              finding && (
                                <CompatibilityBadge
                                  status={
                                    finding.blocksCompletion &&
                                    finding.status !== "incompatible"
                                      ? "insufficient-information"
                                      : finding.status
                                  }
                                />
                              )
                            );
                          })()}
                          {max > 1 && (
                            <label>
                              Quantity{" "}
                              <select
                                aria-label={`Quantity for ${part.name}`}
                                disabled={locked}
                                value={quantity}
                                onChange={(event) =>
                                  apply({
                                    type: "quantity",
                                    id: part.id,
                                    quantity: Number(event.target.value),
                                  })
                                }
                              >
                                {Array.from(
                                  { length: max - total + quantity },
                                  (_, i) => i + 1,
                                ).map((value) => (
                                  <option key={value}>{value}</option>
                                ))}
                              </select>
                            </label>
                          )}
                          {!locked && (
                            <Button asChild size="sm" variant="outline">
                              <Link
                                href={catalogURL({
                                  kind,
                                  pick: "replace",
                                  replace: part.id,
                                })}
                              >
                                Replace
                              </Link>
                            </Button>
                          )}
                          <Button
                            size="sm"
                            type="button"
                            variant="ghost"
                            aria-pressed={locked}
                            aria-label={`${locked ? "Unlock" : "Lock"} ${part.name}`}
                            onClick={() =>
                              apply({ type: "toggle-lock", id: part.id })
                            }
                          >
                            {locked ? (
                              <LockKeyhole size={15} />
                            ) : (
                              <UnlockKeyhole size={15} />
                            )}{" "}
                            {locked ? "Locked" : "Lock"}
                          </Button>
                          <Button
                            size="sm"
                            type="button"
                            variant="ghost"
                            disabled={locked}
                            aria-label={`Remove ${part.name}`}
                            onClick={() =>
                              apply({ type: "remove", id: part.id })
                            }
                          >
                            <Trash2 size={15} />
                          </Button>
                        </div>
                        {part.source.mode === "user" && !locked && (
                          <Button
                            size="sm"
                            type="button"
                            variant="outline"
                            onClick={() => setEditing(part)}
                          >
                            Edit specifications
                          </Button>
                        )}
                        {!!suggestions.get(part.id)?.length && (
                          <details>
                            <summary>Suggested replacements</summary>
                            <ul>
                              {suggestions
                                .get(part.id)
                                ?.map(({ part: alternate, candidate }) => (
                                  <li key={alternate.id}>
                                    <strong>{alternate.name}</strong>
                                    <p className="muted">
                                      {candidate.status === "verified"
                                        ? "Verified for applicable checks"
                                        : "No known conflicts. Verify remaining evidence."}
                                    </p>
                                    <Button
                                      size="sm"
                                      type="button"
                                      variant="outline"
                                      onClick={() =>
                                        apply({
                                          type: "replace",
                                          id: part.id,
                                          part: alternate,
                                        })
                                      }
                                    >
                                      Replace with {alternate.name}
                                    </Button>
                                  </li>
                                ))}
                            </ul>
                          </details>
                        )}
                        {owner && <PartPrice part={part} pricing={pricing} />}
                        <details>
                          <summary>Selected specifications</summary>
                          <SpecList part={part} />
                        </details>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            );
          })}
          <Card
            className="feature-card draft-category"
            aria-label="Accessories"
          >
            <div className="draft-card-title">
              <h2>Accessories</h2>
              <Button asChild variant="outline" size="sm">
                <Link href="/compatibility">
                  Review display and adapter requirements
                </Link>
              </Button>
            </div>
            <p className="muted">
              {[
                ...(settings.options.peripherals ?? []).map(
                  (item) => item.deviceId,
                ),
                ...(settings.options.adapters ?? []).map((item) => item.id),
              ].join(" · ") || "No accessories specified."}
            </p>
          </Card>
        </div>
        <BuildSummary pricing={pricing} inBuilder />
      </div>
      <CustomPartForm
        key={editing?.id ?? "new"}
        current={editing}
        onUpdate={setMessage}
        onDone={() => setEditing(undefined)}
      />
      <AppliedOptimizationCosts draft={draft} />
      {owner && <BuildPricing draft={draft} pricing={pricing} />}
      <CompatibilityOptions />
      <CompatibilityFindings draft={draft} result={report} />
      <Button asChild variant="outline">
        <Link href="/compatibility">Open Compatibility Checker</Link>
      </Button>
    </>
  );
}
