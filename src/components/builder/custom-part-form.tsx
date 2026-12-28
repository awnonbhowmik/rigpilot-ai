"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { categoryLabels, componentKinds } from "@/lib/catalog/categories";
import { componentSchema, formFactor } from "@/schemas/domain";
import type { Component } from "@/types/domain";
import { updateManualDraft } from "./draft-store";

export function CustomPartForm({
  onUpdate,
}: {
  onUpdate: (message: string) => void;
}) {
  const [kind, setKind] = useState<Component["kind"]>("cpu");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const optional = (field: string) =>
      String(data.get(field) ?? "").trim() || undefined;
    const number = (field: string) =>
      optional(field) === undefined ? undefined : Number(optional(field));
    const id = `user-${crypto.randomUUID()}`;
    const part = componentSchema.safeParse({
      id,
      kind,
      name: optional("name"),
      manufacturer: optional("manufacturer"),
      model: optional("model"),
      source: {
        mode: "user",
        provider: "manual-entry",
        reference: id,
        retrievedAt: new Date().toISOString(),
      },
      socket: optional("socket"),
      generation: optional("ram"),
      memoryGeneration: optional("ram"),
      formFactor: optional("form"),
      lengthMm: number("length"),
      maxGpuLengthMm: number("clearance"),
      supportedMotherboardSizes: data.has("supported")
        ? data.getAll("supported")
        : undefined,
    });
    if (!part.success) {
      onUpdate("Check the name and specifications before adding the part.");
      return;
    }
    const result = updateManualDraft({ type: "add", part: part.data });
    onUpdate(
      result.error ??
        (result.persisted
          ? ""
          : "Browser storage is unavailable. Changes will last for this session."),
    );
    if (!result.error) event.currentTarget.reset();
  }

  return (
    <details className="custom-entry">
      <summary>Add specifications for a part you own</summary>
      <form className="feature-form" onSubmit={submit}>
        <div className="form-columns">
          <label>
            Category
            <select
              value={kind}
              onChange={(event) => {
                const choice = componentKinds.find(
                  (option) => option === event.target.value,
                );
                if (choice) setKind(choice);
              }}
            >
              {componentKinds.map((value) => (
                <option key={value} value={value}>
                  {categoryLabels[value]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Part name
            <input required name="name" maxLength={160} />
          </label>
          <label>
            Manufacturer
            <input name="manufacturer" maxLength={160} />
          </label>
          <label>
            Model
            <input name="model" maxLength={160} />
          </label>
        </div>
        <div className="form-columns" key={kind}>
          {(kind === "cpu" || kind === "motherboard") && (
            <label>
              Socket
              <input name="socket" maxLength={160} />
            </label>
          )}
          {(kind === "memory" || kind === "motherboard") && (
            <label>
              RAM generation
              <select name="ram">
                <option value="">Unknown</option>
                <option>DDR4</option>
                <option>DDR5</option>
              </select>
            </label>
          )}
          {kind === "motherboard" && (
            <label>
              Motherboard form factor
              <select name="form">
                <option value="">Unknown</option>
                {formFactor.options.map((factor) => (
                  <option key={factor}>{factor}</option>
                ))}
              </select>
            </label>
          )}
          {kind === "gpu" && (
            <label>
              Graphics card length (mm)
              <input
                name="length"
                type="number"
                min="0.1"
                max="2000"
                step="0.1"
              />
            </label>
          )}
          {kind === "case" && (
            <>
              <label>
                GPU clearance (mm)
                <input
                  name="clearance"
                  type="number"
                  min="0.1"
                  max="2000"
                  step="0.1"
                />
              </label>
              <fieldset>
                <legend>Supported motherboards</legend>
                {formFactor.options.map((factor) => (
                  <label key={factor} className="checkbox-label">
                    <input type="checkbox" name="supported" value={factor} />{" "}
                    {factor}
                  </label>
                ))}
              </fieldset>
            </>
          )}
        </div>
        <div>
          <Button type="submit" variant="outline">
            Add user-entered part
          </Button>
        </div>
      </form>
    </details>
  );
}
