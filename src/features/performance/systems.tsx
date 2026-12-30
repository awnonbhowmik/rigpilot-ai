"use client";

import { PartVisual } from "@/features/catalog/part-visual";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { hardwareName } from "@/features/owner/model/model";
import {
  deviceTypes,
  manualBenchmark,
  systemProfile,
  type PerformanceWorkspace,
  type SystemProfile,
} from "@/features/performance/model/private-model";
import { measuredEfficiency } from "@/features/performance/model/comparison";
import { benchmarkLabel } from "@/features/performance/model/comparison";
import {
  choices,
  currency,
  displayMoney,
  optional,
  parseForm,
  useParts,
  value,
} from "@/features/owner/shared";
import type { Benchmark, Component } from "@/types/domain";
import { useOwnerPerformance } from "./client";

type Entry = PerformanceWorkspace["systems"][number];
function numeric(form: FormData, field: string) {
  return value(form, field) ? Number(value(form, field)) : undefined;
}
function identity(form: FormData, kind: "cpu" | "gpu", parts: Component[]) {
  const part = parts.find(
    (item) => item.id === value(form, `${kind}-id`) && item.kind === kind,
  );
  const model = part?.name ?? optional(form, `${kind}-model`);
  if (!model) return;
  return {
    key: part?.id ?? `owner-${kind}-${model.slice(0, 110)}`,
    kind,
    model,
    manufacturer:
      kind === "gpu" && part?.kind === "gpu"
        ? part.gpuManufacturer
        : (part?.manufacturer ??
          optional(form, `${kind}-maker`) ??
          "Owner supplied"),
    scope: part ? ("exact-model" as const) : ("owner-described" as const),
    platform: part ? ("desktop" as const) : value(form, `${kind}-platform`),
    partNumber: optional(form, `${kind}-mpn`),
    revision: optional(form, `${kind}-revision`),
    vramGiB:
      part?.kind === "gpu" ? part.memoryGiB : numeric(form, `${kind}-vram`),
    powerLimitWatts: numeric(form, `${kind}-power`),
    catalogId: part?.id,
  };
}
function ProcessorFields({
  kind,
  prior,
  parts,
}: {
  kind: "cpu" | "gpu";
  prior?: SystemProfile["cpu"];
  parts: Component[];
}) {
  const title = kind.toUpperCase();
  return (
    <fieldset>
      <legend>{title}</legend>
      <div className="compatibility-inputs">
        <label>
          Desktop catalog {title}
          <select name={`${kind}-id`} defaultValue={prior?.catalogId ?? ""}>
            <option value="">Describe manually</option>
            {parts
              .filter((item) => item.kind === kind)
              .map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
          </select>
        </label>
        <label>
          {title} model
          <input name={`${kind}-model`} defaultValue={prior?.model} />
        </label>
        <label>
          {title} manufacturer
          <input name={`${kind}-maker`} defaultValue={prior?.manufacturer} />
        </label>
        <label>
          {title} platform
          <select
            name={`${kind}-platform`}
            defaultValue={prior?.platform ?? "unknown"}
          >
            {choices(["unknown", "desktop", "mobile", "server", "integrated"])}
          </select>
        </label>
        <label>
          {title} part number
          <input name={`${kind}-mpn`} defaultValue={prior?.partNumber} />
        </label>
        <label>
          {title} hardware revision
          <input name={`${kind}-revision`} defaultValue={prior?.revision} />
        </label>
        {kind === "gpu" && (
          <>
            <label>
              GPU memory (GiB)
              <input
                type="number"
                min={1}
                max={256}
                name="gpu-vram"
                defaultValue={prior?.vramGiB}
              />
            </label>
            <label>
              Known GPU power limit (W)
              <input
                type="number"
                min={1}
                max={2000}
                name="gpu-power"
                defaultValue={prior?.powerLimitWatts}
              />
            </label>
          </>
        )}
      </div>
    </fieldset>
  );
}

export function SystemsWorkspace() {
  const workspace = useOwnerPerformance(true);
  const { parts } = useParts();
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<Entry>();
  const [deleting, setDeleting] = useState("");
  const [armed, setArmed] = useState<z.output<typeof manualBenchmark>[]>();
  const data = workspace.data;
  const prior = edit?.data;
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const next = parseForm(systemProfile, {
        name: value(form, "name"),
        device: value(form, "device"),
        manufacturer: optional(form, "manufacturer"),
        model: optional(form, "model"),
        cpu: identity(form, "cpu", parts),
        gpu: identity(form, "gpu", parts),
        ramGiB: numeric(form, "ram"),
        storageGB: numeric(form, "storage"),
        os: optional(form, "os"),
        osVersion: optional(form, "osVersion"),
        powerConfiguration: optional(form, "power"),
        acquiredOn: optional(form, "date"),
        priorCents: currency(form, "price") ?? undefined,
        notes: value(form, "notes"),
        buildId: optional(form, "build"),
        inventoryIds: form.getAll("inventory").map(String),
      });
      if (
        await workspace.save(
          {
            op: "save-system",
            id: edit?.id ?? crypto.randomUUID(),
            expected: edit?.revision,
            data: next,
          },
          "System profile saved.",
        )
      ) {
        setEdit(undefined);
        setOpen(false);
      }
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Review the system profile.",
      );
    }
  }
  async function measured(event: FormEvent<HTMLFormElement>, systemId: string) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const timestamp = optional(form, "date");
      const next = parseForm(manualBenchmark, {
        systemId,
        device: value(form, "device"),
        suite: value(form, "suite"),
        version: value(form, "version"),
        workload: value(form, "workload"),
        unit: value(form, "unit"),
        classification: value(form, "classification"),
        measuredAt: timestamp
          ? new Date(timestamp).toISOString()
          : new Date().toISOString(),
        protocol: {
          basis: "controlled",
          test: value(form, "test"),
          backend: value(form, "backend"),
          configuration: value(form, "settings"),
          os: value(form, "os"),
          osVersion: value(form, "osVersion"),
          architecture: value(form, "arch"),
          driver: optional(form, "driver"),
          direction: value(form, "direction"),
        },
        samples: value(form, "samples")
          .split(/[\s,]+/)
          .map(Number),
        measuredWallWatts: numeric(form, "wall"),
      });
      await workspace.save(
        { op: "save-benchmarks", rows: [next] },
        "Measurement saved.",
      );
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Review the benchmark values.",
      );
    }
  }
  return (
    <div className="tracking-stack">
      {(error || workspace.error) && (
        <p role="alert" className="form-error">
          {error || workspace.error}
        </p>
      )}
      {workspace.message && <p role="status">{workspace.message}</p>}
      {!data && !workspace.error && <p role="status">Loading systems…</p>}
      {data && (
        <>
          <div className="draft-controls">
            <Button
              type="button"
              onClick={() => {
                setEdit(undefined);
                setOpen(true);
              }}
            >
              Add existing system
            </Button>
            <Button asChild variant="outline">
              <Link href="/upgrade">Open Upgrade Advisor</Link>
            </Button>
          </div>
          {open && (
            <Card className="feature-card">
              <h2>
                {edit ? "Edit existing system" : "Record an existing computer"}
              </h2>
              <form
                className="feature-form"
                key={edit?.id ?? "new"}
                onSubmit={(event) => void save(event)}
              >
                <div className="compatibility-inputs">
                  <label>
                    System name
                    <input
                      name="name"
                      required
                      maxLength={160}
                      defaultValue={prior?.name}
                    />
                  </label>
                  <label>
                    Device type
                    <select
                      name="device"
                      defaultValue={prior?.device ?? "desktop"}
                    >
                      {choices(deviceTypes.options)}
                    </select>
                  </label>
                  <label>
                    Manufacturer
                    <input
                      name="manufacturer"
                      defaultValue={prior?.manufacturer}
                    />
                  </label>
                  <label>
                    System model
                    <input name="model" defaultValue={prior?.model} />
                  </label>
                  <label>
                    RAM (GiB)
                    <input
                      name="ram"
                      type="number"
                      min={1}
                      defaultValue={prior?.ramGiB}
                    />
                  </label>
                  <label>
                    Storage (GB)
                    <input
                      name="storage"
                      type="number"
                      min={1}
                      defaultValue={prior?.storageGB}
                    />
                  </label>
                  <label>
                    Operating system
                    <select name="os" defaultValue={prior?.os ?? ""}>
                      <option value="">Unknown</option>
                      {choices(["linux", "windows", "macos", "other"])}
                    </select>
                  </label>
                  <label>
                    Operating system version
                    <input name="osVersion" defaultValue={prior?.osVersion} />
                  </label>
                  <label>
                    Known power configuration
                    <input
                      name="power"
                      defaultValue={prior?.powerConfiguration}
                    />
                  </label>
                  <label>
                    Acquisition date
                    <input
                      type="date"
                      name="date"
                      defaultValue={prior?.acquiredOn}
                    />
                  </label>
                  <label>
                    Original price in USD
                    <input
                      name="price"
                      inputMode="decimal"
                      defaultValue={
                        prior?.priorCents === undefined
                          ? ""
                          : (prior.priorCents / 100).toFixed(2)
                      }
                    />
                  </label>
                  <label>
                    Linked saved build
                    <select name="build" defaultValue={prior?.buildId ?? ""}>
                      <option value="">No saved build</option>
                      {workspace.tracking?.builds.map(({ id, data }) => (
                        <option key={id} value={id}>
                          {data.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <ProcessorFields kind="cpu" prior={prior?.cpu} parts={parts} />
                <ProcessorFields kind="gpu" prior={prior?.gpu} parts={parts} />
                <details>
                  <summary>Link existing inventory</summary>
                  {workspace.tracking?.inventory.map(({ id, data }) => (
                    <label className="checkbox-label" key={id}>
                      <input
                        type="checkbox"
                        name="inventory"
                        value={id}
                        defaultChecked={prior?.inventoryIds.includes(id)}
                      />
                      {hardwareName(data.hardware)}
                    </label>
                  ))}
                </details>
                <label>
                  Notes
                  <textarea
                    name="notes"
                    maxLength={1600}
                    defaultValue={prior?.notes}
                  />
                </label>
                <div className="draft-controls">
                  <Button type="submit" disabled={workspace.busy}>
                    Save system profile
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
          {!data.systems.length && (
            <Card className="feature-card">
              <h2>No existing systems</h2>
              <p>
                Record the hardware you know. Missing power or benchmark
                readings can be added later.
              </p>
            </Card>
          )}
          {data.systems.map((system) => {
            const info = system.data;
            const measurements = data.measurements.filter(
              ({ systemId }) => systemId === system.id,
            );
            return (
              <Card key={system.id} className="feature-card">
                <h2>{info.name}</h2>
                <p>
                  {info.device} · {info.manufacturer} {info.model} ·{" "}
                  {info.os ?? "Unknown OS"} {info.osVersion}
                </p>
                <dl className="detail-list">
                  <div>
                    <dt>CPU</dt>
                    <dd className="hardware-inline">
                      {info.cpu && (
                        <PartVisual
                          kind="cpu"
                          part={parts.find(
                            ({ id }) => id === info.cpu?.catalogId,
                          )}
                          compact
                        />
                      )}
                      <span>{info.cpu?.model ?? "Unknown"}</span>
                    </dd>
                  </div>
                  <div>
                    <dt>GPU</dt>
                    <dd className="hardware-inline">
                      {info.gpu && (
                        <PartVisual
                          kind="gpu"
                          part={parts.find(
                            ({ id }) => id === info.gpu?.catalogId,
                          )}
                          compact
                        />
                      )}
                      <span>
                        {info.gpu?.model ?? "Unknown"} · Power limit{" "}
                        {info.gpu?.powerLimitWatts === undefined
                          ? "unknown"
                          : `${info.gpu.powerLimitWatts} W`}
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt>Memory and storage</dt>
                    <dd>
                      {info.ramGiB ?? "Unknown"} GiB ·{" "}
                      {info.storageGB ?? "Unknown"} GB
                    </dd>
                  </div>
                  <div>
                    <dt>Prior acquisition cost</dt>
                    <dd>{displayMoney(info.priorCents)}</dd>
                  </div>
                  <div>
                    <dt>Measurements</dt>
                    <dd>{measurements.length}</dd>
                  </div>
                </dl>
                {info.notes && <p>{info.notes}</p>}
                <div className="draft-controls">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setEdit(system);
                      setOpen(true);
                    }}
                  >
                    Edit system
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDeleting(system.id)}
                  >
                    Remove system
                  </Button>
                </div>
                {deleting === system.id && (
                  <div>
                    <p>Delete this system and its private measurements?</p>
                    <Button
                      type="button"
                      disabled={workspace.busy}
                      onClick={() =>
                        void workspace.save(
                          {
                            op: "delete-system",
                            id: system.id,
                            expected: system.revision,
                            confirm: true,
                          },
                          "System removed.",
                        )
                      }
                    >
                      Confirm system removal
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setDeleting("")}
                    >
                      Cancel removal
                    </Button>
                  </div>
                )}
                <details>
                  <summary>Local benchmark evidence</summary>
                  {!!measurements.length && (
                    <ul>
                      {measurements.map(({ id, data }) => (
                        <li key={id}>
                          <MeasurementText record={data} />
                        </li>
                      ))}
                    </ul>
                  )}
                  <form
                    className="feature-form"
                    onSubmit={(event) => void measured(event, system.id)}
                  >
                    <div className="compatibility-inputs">
                      <label>
                        Measured hardware
                        <select name="device">
                          {choices([
                            "cpu",
                            "gpu",
                            "system",
                            "storage",
                            "memory",
                          ])}
                        </select>
                      </label>
                      <label>
                        Benchmark suite
                        <input name="suite" required />
                      </label>
                      <label>
                        Suite version
                        <input name="version" required />
                      </label>
                      <label>
                        Test identifier
                        <input name="test" required />
                      </label>
                      <label>
                        Workload identifier
                        <input name="workload" required />
                      </label>
                      <label>
                        Backend
                        <input name="backend" required />
                      </label>
                      <label>
                        Test configuration
                        <input name="settings" required />
                      </label>
                      <label>
                        OS family
                        <select name="os" defaultValue={info.os ?? "linux"}>
                          {choices(["linux", "windows", "macos", "other"])}
                        </select>
                      </label>
                      <label>
                        Test OS version
                        <input
                          name="osVersion"
                          defaultValue={info.osVersion}
                          required
                        />
                      </label>
                      <label>
                        Architecture
                        <input name="arch" defaultValue="x86-64" required />
                      </label>
                      <label>
                        Driver version
                        <input name="driver" />
                      </label>
                      <label>
                        Result unit
                        <input name="unit" required />
                      </label>
                      <label>
                        Score direction
                        <select name="direction">
                          <option value="max">Higher is better</option>
                          <option value="min">Lower is better</option>
                        </select>
                      </label>
                      <label>
                        Run values separated by commas
                        <input name="samples" required />
                      </label>
                      <label>
                        Evidence type
                        <select name="classification">
                          {choices(["owner-measured", "owner-estimate"])}
                        </select>
                      </label>
                      <label>
                        Test time
                        <input type="datetime-local" name="date" />
                      </label>
                      <label>
                        Measured AC wall power during this test (W)
                        <input name="wall" min={1} type="number" step="any" />
                      </label>
                    </div>
                    <div>
                      <Button type="submit" disabled={workspace.busy}>
                        Save benchmark measurement
                      </Button>
                    </div>
                  </form>
                  <form
                    className="feature-form"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      const form = new FormData(event.currentTarget);
                      setError("");
                      setArmed(undefined);
                      try {
                        const file = form.get("benchmark-file");
                        if (
                          !(file instanceof File) ||
                          !file.size ||
                          file.size > 90_000
                        )
                          throw new Error(
                            "Choose a JSON file smaller than 90 KB.",
                          );
                        const rows = parseForm(
                          z.array(manualBenchmark).min(1).max(24),
                          z
                            .array(z.record(z.string(), z.unknown()))
                            .max(24)
                            .parse(JSON.parse(await file.text()))
                            .map((row) => ({ ...row, systemId: system.id })),
                        );
                        setArmed(rows);
                      } catch (failure) {
                        setError(
                          failure instanceof Error
                            ? failure.message
                            : "Review the benchmark import.",
                        );
                      }
                    }}
                  >
                    <label>
                      Local measurements JSON
                      <input
                        name="benchmark-file"
                        type="file"
                        accept=".json,application/json"
                      />
                    </label>
                    <div>
                      <Button variant="outline" type="submit">
                        Preview measurements
                      </Button>
                    </div>
                  </form>
                  {armed?.[0]?.systemId === system.id && (
                    <div>
                      <p>{armed.length} private records will be added.</p>
                      <Button
                        type="button"
                        disabled={workspace.busy}
                        onClick={async () => {
                          if (
                            await workspace.save(
                              { op: "save-benchmarks", rows: armed },
                              "Imported private measurements.",
                            )
                          )
                            setArmed(undefined);
                        }}
                      >
                        Confirm measurements import
                      </Button>
                    </div>
                  )}
                </details>
              </Card>
            );
          })}
        </>
      )}
    </div>
  );
}

function MeasurementText({ record }: { record: Benchmark }) {
  const watts = measuredEfficiency(record);
  return (
    <>
      {benchmarkLabel(record)} ·{" "}
      {record.score.toLocaleString(undefined, { maximumFractionDigits: 2 })}{" "}
      {record.unit} · {record.evidence?.classification}
      {watts !== undefined &&
        ` · ${watts.toFixed(2)} ${record.unit} per measured wall W`}
    </>
  );
}
