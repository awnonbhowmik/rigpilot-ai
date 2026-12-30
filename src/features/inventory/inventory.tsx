"use client";

import { RecordedHardwareVisual } from "@/features/owner/recorded-hardware-visual";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  hardwareName,
  inventoryData,
  inventoryStatus,
  type SavedInventory,
} from "@/features/owner/model/model";
import type { Component } from "@/types/domain";
import { useTracking } from "../owner/client";
import {
  choices,
  currency,
  displayMoney,
  dollars,
  Feedback,
  HardwareFields,
  optional,
  parseForm,
  readHardware,
  useParts,
  value,
} from "../owner/shared";

export function InventoryWorkspace({ initial }: { initial?: Component }) {
  const state = useTracking();
  const [editing, setEditing] = useState<SavedInventory>();
  const [open, setOpen] = useState(Boolean(initial));
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const current = state.value;
  const { parts, error: catalogError } = useParts(
    initial,
    current?.inventory.flatMap(({ data }) =>
      data.hardware.type === "component" ? [data.hardware.component] : [],
    ) ?? [],
  );
  const record = editing?.data;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    try {
      const data = parseForm(inventoryData, {
        hardware: editing?.purchaseId
          ? record?.hardware
          : readHardware(form, parts),
        quantity: editing?.purchaseId
          ? record?.quantity
          : Number(value(form, "quantity")),
        status: value(form, "status"),
        condition: value(form, "condition"),
        reusable: form.has("reusable"),
        acquisitionDate: optional(form, "date"),
        unitCostCents: currency(form, "cost") ?? undefined,
        notes: value(form, "notes"),
      });
      if (
        await state.perform(
          {
            op: "save-inventory",
            id: editing?.id ?? crypto.randomUUID(),
            expected: editing?.updatedAt,
            data,
          },
          "Inventory saved.",
        )
      ) {
        setEditing(undefined);
        setOpen(false);
      }
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not save this item.",
      );
    }
  }

  return (
    <div className="tracking-stack">
      <Feedback state={state} local={error || catalogError} />
      {current && (
        <>
          <div className="draft-controls">
            <Button
              type="button"
              onClick={() => {
                setEditing(undefined);
                setOpen(true);
              }}
            >
              Add hardware
            </Button>
            <Button asChild variant="outline">
              <Link href="/catalog?source=optimizer">Browse known parts</Link>
            </Button>
          </div>
          {open && (
            <Card className="feature-card">
              <h2>{editing ? "Edit inventory item" : "Record hardware"}</h2>
              <form
                key={editing?.id ?? "new"}
                className="feature-form"
                onSubmit={(event) => void save(event)}
              >
                {!editing?.purchaseId && (
                  <HardwareFields
                    parts={parts}
                    initial={initial}
                    current={record?.hardware}
                  />
                )}
                {editing?.purchaseId && (
                  <p>
                    {hardwareName(editing.data.hardware)} · Quantities follow
                    the purchase ledger.
                  </p>
                )}
                <div className="compatibility-inputs">
                  {!editing?.purchaseId && (
                    <label>
                      Quantity
                      <input
                        name="quantity"
                        type="number"
                        min="0"
                        max="100"
                        required
                        defaultValue={record?.quantity ?? 1}
                      />
                    </label>
                  )}
                  <label>
                    Condition
                    <select
                      name="condition"
                      defaultValue={record?.condition ?? "used"}
                    >
                      {choices(["new", "used", "refurbished", "unknown"])}
                    </select>
                  </label>
                  <label>
                    Status
                    <select
                      name="status"
                      defaultValue={record?.status ?? "available"}
                    >
                      {choices(inventoryStatus.options)}
                    </select>
                  </label>
                  <label>
                    Acquisition date
                    <input
                      name="date"
                      type="date"
                      defaultValue={record?.acquisitionDate}
                    />
                  </label>
                  <label>
                    Original unit price in USD
                    <input
                      name="cost"
                      inputMode="decimal"
                      defaultValue={dollars(record?.unitCostCents)}
                    />
                  </label>
                </div>
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    name="reusable"
                    defaultChecked={record?.reusable ?? true}
                  />{" "}
                  Available for reuse when unassigned
                </label>
                <label>
                  Notes
                  <textarea
                    name="notes"
                    defaultValue={record?.notes}
                    maxLength={1600}
                  />
                </label>
                <div className="draft-controls">
                  <Button type="submit" disabled={state.busy}>
                    Save inventory item
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setOpen(false)}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            </Card>
          )}
          <label>
            Find owned hardware
            <input
              value={query}
              onChange={({ target }) => setQuery(target.value)}
            />
          </label>
          {!current.inventory.length && (
            <Card className="feature-card">
              <h2>No hardware recorded</h2>
              <p>
                Add a part you already own or add a delivered purchase to
                inventory.
              </p>
            </Card>
          )}
          {current.inventory
            .filter(({ data }) =>
              hardwareName(data.hardware)
                .toLowerCase()
                .includes(query.toLowerCase()),
            )
            .map((item) => {
              const { data } = item;
              const assigned = current.allocations.filter(
                ({ inventoryId }) => inventoryId === item.id,
              );
              return (
                <Card key={item.id} className="feature-card">
                  <div className="hardware-inline">
                    <RecordedHardwareVisual hardware={data.hardware} />
                    <h2>{hardwareName(data.hardware)}</h2>
                  </div>
                  <p>
                    {data.quantity} units · {data.condition} · {data.status} ·{" "}
                    {data.reusable ? "Reusable" : "Reuse disabled"}
                  </p>
                  <p>
                    Acquired {data.acquisitionDate ?? "on an unknown date"} ·
                    Original unit cost {displayMoney(data.unitCostCents)}
                  </p>
                  {data.notes && <p>{data.notes}</p>}
                  {!!assigned.length && (
                    <ul>
                      {assigned.map(({ buildId, quantity }) => (
                        <li key={buildId}>
                          {quantity} units assigned to{" "}
                          {
                            current.builds.find(({ id }) => id === buildId)
                              ?.data.name
                          }
                        </li>
                      ))}
                    </ul>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setEditing(item);
                      setOpen(true);
                    }}
                  >
                    Edit hardware
                  </Button>
                  <details>
                    <summary>Assign or release units</summary>
                    <form
                      className="feature-form"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const form = new FormData(event.currentTarget);
                        void state.perform(
                          {
                            op: "allocate",
                            data: {
                              buildId: value(form, "build"),
                              inventoryId: item.id,
                              quantity: Number(value(form, "quantity")),
                            },
                          },
                          "Build allocation updated.",
                        );
                      }}
                    >
                      <div className="compatibility-inputs">
                        <label>
                          Saved build
                          <select name="build" required defaultValue="">
                            <option value="" disabled>
                              Choose a build
                            </option>
                            {current.builds.map(({ id, data: build }) => (
                              <option value={id} key={id}>
                                {build.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Assigned quantity
                          <input
                            name="quantity"
                            type="number"
                            min="0"
                            max={data.quantity}
                            required
                            defaultValue="1"
                          />
                        </label>
                      </div>
                      <p>
                        Enter zero to release all units assigned to the selected
                        build.
                      </p>
                      <div>
                        <Button
                          type="submit"
                          variant="outline"
                          disabled={!current.builds.length || state.busy}
                        >
                          Confirm assignment
                        </Button>
                      </div>
                    </form>
                  </details>
                </Card>
              );
            })}
        </>
      )}
    </div>
  );
}
