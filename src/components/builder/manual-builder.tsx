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
import { categoryLabels } from "@/lib/catalog/categories";
import {
  buildOrder,
  quantityLimit,
  type DraftAction,
} from "@/lib/catalog/draft";
import { AppliedOptimizationCosts } from "@/components/optimizer/applied-costs";
import { AccessoryDraft } from "@/components/catalog/accessory-draft";
import { plannedAccessories } from "@/lib/hardware/accessories";
import { PurchasePlanner } from "@/components/retailers/purchase-planner";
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
import { CatalogPrice, catalogPrice } from "@/components/catalog/catalog-price";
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
  const { stock, purchased, build } = usePrivateBuild();
  const [viewedAt] = useState(Date.now);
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
  function apply(action: DraftAction) {
    const result = updateManualDraft(action);
    setMessage(
      result.error ??
        (result.persisted
          ? ""
          : "Browser storage is unavailable. Changes will last for this session."),
    );
  }
  function exportParts() {
    const lines = buildOrder.flatMap((kind) =>
      draft
        .filter(({ part }) => part.kind === kind)
        .map(
          ({ part, quantity, locked }) =>
            `${categoryLabels[kind]} · ${quantity} × ${part.name} · ${part.id}${purchased.includes(part.id) ? " · Purchased" : locked ? " · Locked" : ""}`,
        ),
    );
    for (const { part, quantity, owned } of plannedAccessories(
      settings.options,
    ))
      lines.push(`Accessory · ${quantity} × ${part.name} · ${owned} owned`);
    const url = URL.createObjectURL(
      new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "rigpilot-parts.txt";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <>
      {owner && <DraftSaveButton />}
      <details className="build-workspace-tools">
        <summary>Build actions</summary>
        <nav className="build-workspace-actions" aria-label="Build actions">
          <Button asChild size="sm" variant="outline">
            <Link href="/optimizer">Optimize remaining components</Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="#build-findings">Review compatibility</Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/compare">Compare builds</Link>
          </Button>
          <Button
            size="sm"
            type="button"
            variant="outline"
            disabled={
              !draft.length && !plannedAccessories(settings.options).length
            }
            onClick={exportParts}
          >
            Export parts list
          </Button>
          {owner && (
            <Button asChild size="sm" variant="outline">
              <Link href="#buying-plan">Check prices</Link>
            </Button>
          )}
          {owner && (
            <Button asChild size="sm" variant="outline">
              <Link href="/inventory">Add owned hardware</Link>
            </Button>
          )}
          {owner && build && (
            <Button asChild size="sm" variant="outline">
              <Link href="/builds">Manage saved build</Link>
            </Button>
          )}
        </nav>
      </details>
      <div className="draft-summary">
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
        <div className="manual-component-rows">
          {buildOrder.map((kind) => {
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
                id={`build-${kind}`}
                aria-label={categoryLabels[kind]}
              >
                <div className="draft-card-title">
                  <h2>{categoryLabels[kind]}</h2>
                  {!(entries.length && max === 1) && (
                    <Button
                      asChild
                      size="sm"
                      variant={entries.length ? "outline" : "default"}
                    >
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
                  )}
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
                        <div className="manual-part-price">
                          <CatalogPrice
                            price={catalogPrice(part.id, pricing, viewedAt)}
                          />
                          {purchased.includes(part.id) ? (
                            <p className="muted">Purchased · protected</p>
                          ) : (
                            stock.some((item) => item.part.id === part.id) && (
                              <p className="muted">
                                {Math.min(
                                  quantity,
                                  stock.find((item) => item.part.id === part.id)
                                    ?.quantity ?? 0,
                                )}{" "}
                                owned
                              </p>
                            )
                          )}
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
                            disabled={purchased.includes(part.id)}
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
                        {owner && (
                          <details className="manual-part-details">
                            <summary>Check or enter price</summary>
                            <PartPrice part={part} pricing={pricing} />
                          </details>
                        )}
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
            <AccessoryDraft owner={owner} pricing={pricing} />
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
      {owner && (
        <PurchasePlanner
          draft={draft}
          pricing={pricing}
          checks={report.checks}
        />
      )}
      {owner && <BuildPricing draft={draft} pricing={pricing} />}
      <CompatibilityOptions />
      <div id="build-findings">
        <CompatibilityFindings draft={draft} result={report} />
      </div>
      <Button asChild variant="outline">
        <Link href="/compatibility">Open Compatibility Checker</Link>
      </Button>
    </>
  );
}
