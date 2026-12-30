"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { z } from "zod";
import { accessoryCatalog, getAccessory } from "@/lib/hardware/accessories";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  componentKinds,
  categoryLabels,
} from "@/features/catalog/model/categories";
import { parseDollarInput, formatCents } from "@/lib/validation/money";
import { componentSchema } from "@/schemas/domain";
import type { Component } from "@/types/domain";
import type { Tracking } from "./client";
import { hardware } from "@/features/owner/model/model";

export const value = (form: FormData, key: string) =>
  String(form.get(key) ?? "").trim();
export const optional = (form: FormData, key: string) =>
  value(form, key) || undefined;
export function currency(form: FormData, key: string, absent?: number | null) {
  const raw = value(form, key);
  if (!raw) return absent;
  const parsed = parseDollarInput(raw);
  if (parsed === null || parsed > 100_000_000)
    throw new Error("Enter an amount in USD with up to two decimal places.");
  return parsed;
}
export const displayMoney = (amount: number | null | undefined) =>
  amount == null ? "Unknown" : formatCents(amount);
export const dollars = (amount: number | null | undefined) =>
  amount == null ? "" : (amount / 100).toFixed(2);
export const choices = (values: readonly string[]) =>
  values.map((item) => (
    <option value={item} key={item}>
      {item}
    </option>
  ));
export const today = () => new Date().toISOString().slice(0, 10);
export function parseForm<T extends z.ZodType>(
  schema: T,
  body: unknown,
): z.output<T> {
  const result = schema.safeParse(body);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new Error(`${issue.path.join(".") || "Form"} · ${issue.message}`);
  }
  return result.data;
}

export function Feedback({
  state,
  local,
}: {
  state: Tracking;
  local?: string;
}) {
  return (
    <>
      {(local || state.error) && (
        <p role="alert" className="form-error">
          {local || state.error}
        </p>
      )}
      {state.status && <p role="status">{state.status}</p>}
      {!state.value && !state.error && (
        <p role="status">Loading private workspace…</p>
      )}
    </>
  );
}

export function OwnerGate() {
  return (
    <Card className="feature-card">
      <h2>Private workspace</h2>
      <p>
        Sign in as the configured owner to access saved builds and personal
        tracking.
      </p>
      <Button asChild>
        <Link href="/settings">Open owner settings</Link>
      </Button>
    </Card>
  );
}

export function useParts(initial?: Component, extras: Component[] = []) {
  const [catalog, setCatalog] = useState<Component[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    const request = new AbortController();
    fetch("/catalog-data/optimizer.json", { signal: request.signal })
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((data: unknown) =>
        setCatalog(componentSchema.array().max(400).parse(data)),
      )
      .catch(() => {
        if (!request.signal.aborted)
          setError(
            "The optimizer catalog is unavailable. You can still use an existing or custom part.",
          );
      });
    return () => request.abort();
  }, []);
  return {
    parts: [
      ...new Map(
        [...catalog, ...extras, ...(initial ? [initial] : [])].map((part) => [
          part.id,
          part,
        ]),
      ).values(),
    ].sort((a, b) => a.name.localeCompare(b.name)),
    error,
  };
}

export function PartSelect({
  parts,
  initial,
  allowCustom = false,
}: {
  parts: Component[];
  initial?: Component;
  allowCustom?: boolean;
}) {
  return (
    <label>
      Component
      <select name="part" required defaultValue={initial?.id ?? ""}>
        <option value="" disabled>
          Choose a part
        </option>
        {allowCustom && (
          <>
            <option value="custom">Custom PC part</option>
            <option value="accessory">Accessory or peripheral</option>
          </>
        )}
        {parts.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

export function HardwareFields({
  parts,
  initial,
  current,
}: {
  parts: Component[];
  initial?: Component;
  current?: z.output<typeof hardware>;
}) {
  const original = current?.type === "component" ? current.component : initial;
  return (
    <>
      <label>
        Component
        <select
          name="part"
          required
          defaultValue={
            current?.type === "accessory"
              ? (current.catalogId ?? "accessory")
              : (original?.id ?? "")
          }
        >
          <option value="" disabled>
            Choose a part
          </option>
          <option value="custom">Custom PC part</option>
          <option value="accessory">Accessory or peripheral</option>
          <optgroup label="Reviewed accessories">
            {accessoryCatalog.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </optgroup>
          {parts.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <details>
        <summary>Custom hardware details</summary>
        <div className="compatibility-inputs">
          <label>
            Custom name
            <input
              name="customName"
              maxLength={160}
              defaultValue={
                current?.type === "accessory" ? current.name : undefined
              }
            />
          </label>
          <label>
            Category
            <select name="kind">
              {componentKinds.map((kind) => (
                <option value={kind} key={kind}>
                  {categoryLabels[kind]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Manufacturer
            <input
              name="manufacturer"
              maxLength={160}
              defaultValue={
                current?.type === "accessory" ? current.manufacturer : undefined
              }
            />
          </label>
          <label>
            Model or part number
            <input
              name="model"
              maxLength={160}
              defaultValue={
                current?.type === "accessory" ? current.model : undefined
              }
            />
          </label>
          <label>
            Technical specifications as JSON
            <textarea
              name="specifications"
              rows={2}
              maxLength={4000}
              placeholder={'{"socket":"AM5"}'}
            />
          </label>
        </div>
      </details>
    </>
  );
}

export function readHardware(form: FormData, parts: Component[]) {
  const id = value(form, "part");
  const accessory = getAccessory(id);
  if (accessory)
    return parseForm(hardware, {
      type: "accessory",
      catalogId: id,
      name: accessory.name,
      model: accessory.model,
      manufacturer: accessory.manufacturer,
    });
  if (id !== "custom" && id !== "accessory") {
    return parseForm(hardware, {
      type: "component",
      component: parts.find((part) => part.id === id),
    });
  }
  const common = {
    name: value(form, "customName"),
    manufacturer: optional(form, "manufacturer"),
    model: optional(form, "model"),
  };
  if (id === "accessory")
    return parseForm(hardware, { type: "accessory", ...common });
  const specs = z
    .record(z.string(), z.unknown())
    .parse(JSON.parse(value(form, "specifications") || "{}"));
  if (
    ["id", "kind", "source", "name", "manufacturer", "model"].some((key) =>
      Object.hasOwn(specs, key),
    )
  )
    throw new Error(
      "Technical specifications must contain category fields only.",
    );
  const uuid = "custom-" + crypto.randomUUID();
  const component = parseForm(componentSchema, {
    ...specs,
    ...common,
    id: uuid,
    kind: value(form, "kind"),
    source: {
      provider: "manual",
      mode: "user",
      reference: uuid,
      retrievedAt: new Date().toISOString(),
    },
  });
  if (Object.keys(specs).some((key) => !(key in component)))
    throw new Error(
      "One or more specifications do not apply to this category.",
    );
  return { type: "component" as const, component };
}

export function download(filename: string, contents: string, type: string) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const link = document.createElement("a");
  link.download = filename;
  link.href = url;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
