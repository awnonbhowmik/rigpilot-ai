"use client";

import Link from "next/link";
import { useState } from "react";
import { LockKeyhole, Plus, Search, Trash2, UnlockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SourceBadge } from "@/components/catalog/source-info";
import { SpecList } from "@/components/catalog/spec-list";
import { categoryLabels, componentKinds } from "@/lib/catalog/categories";
import { quantityLimit, type DraftAction } from "@/lib/catalog/draft";
import { CustomPartForm } from "./custom-part-form";
import { useManualDraft, updateManualDraft } from "./draft-store";
import { ManualCompatibility } from "./manual-compatibility";
import {
  BuildPricing,
  PartPrice,
  useOwnerPricing,
} from "@/components/retailers/manual-pricing";

export function ManualBuilder({ owner = false }: { owner?: boolean }) {
  const draft = useManualDraft();
  const pricing = useOwnerPricing(owner);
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
      <CustomPartForm onUpdate={setMessage} />
      {owner && <BuildPricing draft={draft} pricing={pricing} />}
      <ManualCompatibility />
    </>
  );
}
