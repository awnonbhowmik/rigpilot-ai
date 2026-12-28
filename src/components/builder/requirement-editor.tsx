"use client";

import { z } from "zod";
import {
  fields,
  type Field,
  type RequirementRow,
  type RequirementValue,
} from "@/lib/ai/requirements";
import { workloadNames } from "@/lib/ai/profiles";
import { formatCents, parseDollarInput } from "@/lib/validation/money";
import { objectives } from "@/schemas/planning";

const readable: Record<string, string> = {
  ...workloadNames,
  ...objectives,
  mATX: "Micro-ATX",
  DP: "DisplayPort",
  "micro-center": "Micro Center",
  amazon: "Amazon",
  newegg: "Newegg",
  "best-buy": "Best Buy",
  "bh-photo": "B&H Photo Video",
  walmart: "Walmart",
  adorama: "Adorama",
  windows: "Windows",
  linux: "Linux",
  either: "Either OS",
  wifi: "Wi-Fi",
};
function displayChoice(value: string) {
  return Object.hasOwn(readable, value) ? readable[value] : value;
}

export function formatRequirement(field: Field, value: RequirementValue) {
  if (Array.isArray(value)) return value.map(displayChoice).join(", ");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number")
    return fields[field].unit === "USD"
      ? formatCents(value)
      : [value, fields[field].unit].filter(Boolean).join(" ");
  return displayChoice(value);
}

export function RequirementEditor({
  field,
  row,
  onChange,
}: {
  field: Field;
  row?: RequirementRow;
  onChange: (value: RequirementValue | undefined) => void;
}) {
  const { name, schema, unit } = fields[field];
  const original = row?.value;
  if (schema instanceof z.ZodEnum || schema instanceof z.ZodBoolean) {
    const choices =
      schema instanceof z.ZodEnum
        ? (schema.options as string[])
        : ["true", "false"];
    return (
      <label>
        {name}
        <select
          value={original === undefined ? "" : String(original)}
          onChange={(event) => {
            const selected = event.target.value;
            onChange(
              selected === ""
                ? undefined
                : schema instanceof z.ZodBoolean
                  ? selected === "true"
                  : selected,
            );
          }}
        >
          <option value="">Not specified</option>
          {choices.map((choice) => (
            <option key={choice} value={choice}>
              {choice === "true"
                ? "Yes"
                : choice === "false"
                  ? "No"
                  : displayChoice(choice)}
            </option>
          ))}
        </select>
      </label>
    );
  }
  if (schema instanceof z.ZodArray && schema.element instanceof z.ZodEnum) {
    const list = Array.isArray(original) ? original : [];
    const choices = schema.element.options as string[];
    return (
      <fieldset className="ai-inline-choices">
        <legend>{name}</legend>
        {choices.map((choice) => (
          <label key={choice} className="checkbox-label">
            <input
              type="checkbox"
              checked={list.includes(choice)}
              onChange={({ target }) => {
                const values = target.checked
                  ? [...list, choice]
                  : list.filter((item) => item !== choice);
                onChange(values.length ? values : undefined);
              }}
            />{" "}
            {displayChoice(choice)}
          </label>
        ))}
      </fieldset>
    );
  }
  const display =
    original === undefined
      ? ""
      : unit === "USD" && typeof original === "number"
        ? (original / 100).toFixed(2)
        : Array.isArray(original)
          ? original.join(", ")
          : String(original);
  return (
    <label>
      {name}
      {unit ? ` (${unit})` : ""}
      <input
        key={display}
        defaultValue={display}
        maxLength={field === "owned" ? 3800 : 120}
        inputMode={
          unit === "USD"
            ? "decimal"
            : schema instanceof z.ZodNumber || field === "zip"
              ? "numeric"
              : "text"
        }
        onBlur={({ target }) => {
          const text = target.value.trim();
          if (text === display) return;
          if (!text) return onChange(undefined);
          const entered =
            unit === "USD"
              ? parseDollarInput(text.replace(/^\$/, "").replaceAll(",", ""))
              : schema instanceof z.ZodNumber
                ? Number(text)
                : schema instanceof z.ZodArray
                  ? text
                      .split(",")
                      .map((item) => item.trim())
                      .filter(Boolean)
                  : text;
          if (entered !== null && schema.safeParse(entered).success) {
            target.setCustomValidity("");
            onChange(entered);
          } else {
            target.setCustomValidity(`Enter a valid ${name.toLowerCase()}.`);
            target.reportValidity();
          }
        }}
        onChange={({ target }) => target.setCustomValidity("")}
      />
    </label>
  );
}
