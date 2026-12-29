"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  categoryLabels,
  componentKinds,
} from "@/features/catalog/model/categories";
import { componentSchema, formFactor } from "@/schemas/domain";
import type { Component } from "@/types/domain";
import { updateManualDraft } from "./draft-store";

export function CustomPartForm({
  onUpdate,
  current,
  onDone,
}: {
  onUpdate: (message: string) => void;
  current?: Component;
  onDone?: () => void;
}) {
  const [kind, setKind] = useState<Component["kind"]>(current?.kind ?? "cpu");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const optional = (field: string) =>
      String(data.get(field) ?? "").trim() || undefined;
    const number = (field: string) =>
      optional(field) === undefined ? undefined : Number(optional(field));
    const id = current?.id ?? `user-${crypto.randomUUID()}`;
    const part = componentSchema.safeParse({
      ...current,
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
      formFactor:
        kind === "storage"
          ? optional("storageForm")
          : kind === "motherboard"
            ? optional("form")
            : current && "formFactor" in current
              ? current.formFactor
              : undefined,
      lengthMm:
        kind === "gpu"
          ? number("length")
          : current && "lengthMm" in current
            ? current.lengthMm
            : undefined,
      capacityGiB: number("ramCapacity"),
      moduleCount: number("dimmCount"),
      capacityGB: number("driveCapacity"),
      interface: optional("storageInterface"),
      capacityWatts: number("watts"),
      memorySlots: number("boardSlots"),
      maxMemoryGiB: number("boardRamCapacity"),
      memoryGiB: number("vram"),
      maxGpuLengthMm: number("clearance"),
      supportedMotherboardSizes: data.has("supported")
        ? data.getAll("supported")
        : undefined,
    });
    if (!part.success) {
      onUpdate("Check the name and specifications before adding the part.");
      return;
    }
    const result = updateManualDraft(
      current
        ? { type: "update", id, part: part.data }
        : { type: "add", part: part.data },
    );
    onUpdate(
      result.error ??
        (result.persisted
          ? ""
          : "Browser storage is unavailable. Changes will last for this session."),
    );
    if (!result.error) {
      event.currentTarget.reset();
      onDone?.();
    }
  }

  return (
    <details className="custom-entry" open={current ? true : undefined}>
      <summary>
        {current
          ? `Edit ${current.name}`
          : "Add specifications for a part you own"}
      </summary>
      <form className="feature-form" onSubmit={submit}>
        <div className="form-columns">
          <label>
            Category
            <select
              value={kind}
              disabled={!!current}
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
            <input
              required
              name="name"
              defaultValue={current?.name}
              maxLength={160}
            />
          </label>
          <label>
            Manufacturer
            <input
              name="manufacturer"
              defaultValue={current?.manufacturer}
              maxLength={160}
            />
          </label>
          <label>
            Model
            <input name="model" defaultValue={current?.model} maxLength={160} />
          </label>
        </div>
        <div className="form-columns" key={kind}>
          {(kind === "cpu" || kind === "motherboard") && (
            <label>
              Socket
              <input
                name="socket"
                defaultValue={
                  current && "socket" in current ? current.socket : undefined
                }
                maxLength={160}
              />
            </label>
          )}
          {(kind === "memory" || kind === "motherboard") && (
            <label>
              RAM generation
              <select
                name="ram"
                defaultValue={
                  current?.kind === "memory"
                    ? current.generation
                    : current?.kind === "motherboard"
                      ? current.memoryGeneration
                      : ""
                }
              >
                <option value="">Unknown</option>
                <option>DDR4</option>
                <option>DDR5</option>
              </select>
            </label>
          )}
          {kind === "motherboard" && (
            <label>
              Motherboard form factor
              <select
                name="form"
                defaultValue={
                  current?.kind === "motherboard" ? current.formFactor : ""
                }
              >
                <option value="">Unknown</option>
                {formFactor.options.map((factor) => (
                  <option key={factor}>{factor}</option>
                ))}
              </select>
            </label>
          )}
          {kind === "memory" && (
            <>
              <label>
                Capacity per kit (GiB)
                <input
                  type="number"
                  name="ramCapacity"
                  min={1}
                  defaultValue={
                    current?.kind === "memory" ? current.capacityGiB : undefined
                  }
                />
              </label>
              <label>
                Modules per kit
                <input
                  type="number"
                  name="dimmCount"
                  min={1}
                  defaultValue={
                    current?.kind === "memory" ? current.moduleCount : undefined
                  }
                />
              </label>
            </>
          )}
          {kind === "motherboard" && (
            <>
              <label>
                DIMM slots
                <input
                  type="number"
                  name="boardSlots"
                  min={1}
                  defaultValue={
                    current?.kind === "motherboard"
                      ? current.memorySlots
                      : undefined
                  }
                />
              </label>
              <label>
                Maximum RAM (GiB)
                <input
                  type="number"
                  name="boardRamCapacity"
                  min={1}
                  defaultValue={
                    current?.kind === "motherboard"
                      ? current.maxMemoryGiB
                      : undefined
                  }
                />
              </label>
            </>
          )}
          {kind === "storage" && (
            <>
              <label>
                Capacity (GB)
                <input
                  type="number"
                  name="driveCapacity"
                  min={1}
                  defaultValue={
                    current?.kind === "storage" ? current.capacityGB : undefined
                  }
                />
              </label>
              <label>
                Storage protocol
                <select
                  name="storageInterface"
                  defaultValue={
                    current?.kind === "storage" ? current.interface : ""
                  }
                >
                  <option value="">Unknown</option>
                  <option>SATA</option>
                  <option>NVMe</option>
                  <option>SAS</option>
                </select>
              </label>
              <label>
                Storage form factor
                <input
                  name="storageForm"
                  maxLength={120}
                  defaultValue={
                    current?.kind === "storage" ? current.formFactor : undefined
                  }
                />
              </label>
            </>
          )}
          {kind === "psu" && (
            <label>
              Rated capacity (W)
              <input
                type="number"
                name="watts"
                min={1}
                defaultValue={
                  current?.kind === "psu" ? current.capacityWatts : undefined
                }
              />
            </label>
          )}
          {kind === "gpu" && (
            <>
              <label>
                Dedicated VRAM (GiB)
                <input
                  name="vram"
                  type="number"
                  min={1}
                  defaultValue={
                    current?.kind === "gpu" ? current.memoryGiB : undefined
                  }
                />
              </label>
              <label>
                Graphics card length (mm)
                <input
                  name="length"
                  defaultValue={
                    current?.kind === "gpu" ? current.lengthMm : undefined
                  }
                  type="number"
                  min="0.1"
                  max="2000"
                  step="0.1"
                />
              </label>
            </>
          )}
          {kind === "case" && (
            <>
              <label>
                GPU clearance (mm)
                <input
                  name="clearance"
                  defaultValue={
                    current?.kind === "case"
                      ? current.maxGpuLengthMm
                      : undefined
                  }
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
                    <input
                      type="checkbox"
                      name="supported"
                      value={factor}
                      defaultChecked={
                        current?.kind === "case" &&
                        current.supportedMotherboardSizes?.includes(factor)
                      }
                    />{" "}
                    {factor}
                  </label>
                ))}
              </fieldset>
            </>
          )}
        </div>
        <div>
          <Button type="submit" variant="outline">
            {current ? "Save specifications" : "Add user-entered part"}
          </Button>
          {current && (
            <Button type="button" variant="ghost" onClick={onDone}>
              Cancel editing
            </Button>
          )}
        </div>
      </form>
    </details>
  );
}
