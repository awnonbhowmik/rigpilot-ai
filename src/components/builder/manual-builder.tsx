"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { LockKeyhole, Plus, Search, Trash2, UnlockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SourceBadge } from "@/components/catalog/source-info";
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
import { useCompatibilitySettings } from "./compatibility-store";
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
      </div>
      {message && (
        <p className="form-error draft-message" role="alert">
          {message}
        </p>
      )}
      <div className="draft-grid">
        {componentKinds.map((kind) => {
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
                  <Link prefetch={false} href={`/catalog?kind=${kind}`}>
                    <Search size={14} />{" "}
                    {entries.length && max === 1
                      ? "Find replacement"
                      : "Search catalog"}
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
                      <div className="draft-item-heading">
                        <strong>{part.name}</strong>
                        <SourceBadge part={part} />
                      </div>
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
                          onClick={() => apply({ type: "remove", id: part.id })}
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
