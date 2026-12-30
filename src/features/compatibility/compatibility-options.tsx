"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { CompatibilitySettings } from "@/features/compatibility/model/context";
import {
  saveCompatibilitySettings,
  useCompatibilitySettings,
} from "./compatibility-store";

const wacom = "wacom-one-14-dtc141";
const converter = "wacom-ack45719z";
const osChoices = [
  "Either",
  "Windows",
  "Ubuntu",
  "Debian",
  "Fedora",
  "Other Linux",
];
const targets = {
  ramGiB: "Minimum RAM (GiB)",
  storageGB: "Minimum storage (GB)",
  vramGiB: "Minimum GPU VRAM (GiB)",
  maxCaseVolumeLitres: "Maximum case size (L)",
  maxEstimatedWatts: "Maximum sustained power (W)",
} as const;

export function CompatibilityOptions() {
  const settings = useCompatibilitySettings();
  const [message, setMessage] = useState("");
  return (
    <Card className="feature-card compatibility-panel">
      <details>
        <summary>Compatibility requirements and evidence</summary>
        <OptionsForm
          key={JSON.stringify(settings)}
          settings={settings}
          onMessage={setMessage}
        />
      </details>
      {message && <p role="status">{message}</p>}
    </Card>
  );
}

function OptionsForm({
  settings,
  onMessage,
}: {
  settings: CompatibilitySettings;
  onMessage: (text: string) => void;
}) {
  const { options } = settings;
  const os =
    options.os ??
    (settings.requirements
      ? {
          family: settings.requirements.operatingSystem,
          distribution: undefined,
          version: undefined,
          kernel: undefined,
          driver: undefined,
        }
      : undefined);
  const display = options.displays?.find(
    (item) => item.name === "General monitors",
  );
  const [advanced, setAdvanced] = useState(false);
  const distro = os?.distribution;
  const osValue =
    os?.family === "windows"
      ? "Windows"
      : os?.family === "linux"
        ? osChoices.includes(distro ?? "")
          ? distro
          : "Other Linux"
        : "Either";
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = (name: string) =>
      String(data.get(name) ?? "").trim() || undefined;
    const amount = (name: string) =>
      value(name) ? Number(value(name)) : undefined;
    try {
      let patch: Parameters<typeof saveCompatibilitySettings>[0];
      if (advanced) {
        const raw = value("advanced") ?? "{}";
        if (raw.length > 180_000) throw new Error("Evidence is too large.");
        const parsed = JSON.parse(raw);
        patch = {
          options: parsed.options ?? {},
          userEvidence: parsed.userEvidence ?? [],
        };
      } else {
        const selected = value("os");
        const target = (name: keyof typeof targets) => {
          const raw = amount(name);
          return raw === undefined
            ? undefined
            : {
                value: raw,
                importance: options[name]?.importance ?? ("required" as const),
              };
        };
        const count = amount("monitors");
        const width = amount("width");
        const height = amount("height");
        const hz = amount("hz");
        if ((width || height || hz) && !(count && width && height && hz)) {
          onMessage(
            "Enter monitor count, width, height and refresh rate together.",
          );
          return;
        }
        const chosen = value("connection");
        const connection =
          chosen === "HDMI" ||
          chosen === "DP" ||
          chosen === "USB-C DP Alt Mode" ||
          chosen === "Thunderbolt video" ||
          chosen === "USB4 video"
            ? chosen
            : undefined;
        patch = {
          options: {
            ...options,
            os: {
              ...os,
              family:
                selected === "Either"
                  ? "either"
                  : selected === "Windows"
                    ? "windows"
                    : "linux",
              distribution:
                selected === "Other Linux"
                  ? value("distribution")
                  : selected === "Either" || selected === "Windows"
                    ? undefined
                    : selected,
              version: value("osVersion"),
              kernel: value("kernel"),
              driver: value("driver"),
            },
            bios: value("bios"),
            boardRevision: value("revision"),
            ramGiB: target("ramGiB"),
            storageGB: target("storageGB"),
            vramGiB: target("vramGiB"),
            maxCaseVolumeLitres: target("maxCaseVolumeLitres"),
            maxEstimatedWatts: target("maxEstimatedWatts"),
            cuda: data.has("cuda")
              ? {
                  ...options.cuda,
                  toolkit: value("toolkit"),
                  importance: options.cuda?.importance ?? "required",
                }
              : undefined,
            displays: [
              ...(options.displays ?? []).filter(
                (item) => item.name !== "General monitors",
              ),
              ...(count
                ? [
                    {
                      name: "General monitors",
                      quantity: count,
                      mode:
                        width && height && hz
                          ? { width, height, hz }
                          : undefined,
                      connections: connection
                        ? ([connection] as NonNullable<
                            NonNullable<
                              CompatibilitySettings["options"]["displays"]
                            >[number]["connections"]
                          >)
                        : undefined,
                      importance: "required" as const,
                    },
                  ]
                : []),
            ],
            peripherals: [
              ...(options.peripherals ?? []).filter(
                (item) => item.deviceId !== wacom,
              ),
              ...(data.has("wacom")
                ? [
                    {
                      deviceId: wacom,
                      quantity: 1,
                      importance: "required" as const,
                    },
                  ]
                : []),
            ],
            adapters: [
              ...(options.adapters ?? []).filter(
                (item) => item.id !== converter,
              ),
              ...(data.has("converter")
                ? [{ id: converter, quantity: 1 }]
                : []),
            ],
          },
        };
      }
      const result = saveCompatibilitySettings(patch);
      onMessage(
        result.error ??
          (result.persisted
            ? "Compatibility requirements saved to this browser."
            : "Requirements are saved for this session."),
      );
    } catch {
      onMessage(
        "Enter valid compatibility settings JSON within the size limit.",
      );
    }
  }
  return (
    <form className="feature-form" onSubmit={submit}>
      <label className="checkbox-label">
        <input
          type="checkbox"
          checked={advanced}
          onChange={(event) => setAdvanced(event.target.checked)}
        />
        Edit structured requirements and user evidence
      </label>
      {advanced ? (
        <label>
          Compatibility JSON
          <textarea
            name="advanced"
            rows={14}
            maxLength={180_000}
            spellCheck={false}
            defaultValue={JSON.stringify(
              { options, userEvidence: settings.userEvidence },
              null,
              2,
            )}
          />
          <span className="muted">
            User evidence remains unreviewed. Use the rule details to find
            component IDs and the architecture guide for record fields.
          </span>
        </label>
      ) : (
        <>
          <div className="compatibility-inputs">
            <label>
              Operating system
              <select name="os" defaultValue={osValue}>
                {osChoices.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label>
              Other distribution
              <input
                name="distribution"
                defaultValue={osValue === "Other Linux" ? distro : ""}
                maxLength={120}
              />
            </label>
            <label>
              OS version
              <input
                name="osVersion"
                defaultValue={os?.version}
                maxLength={120}
              />
            </label>
            <label>
              Kernel version
              <input name="kernel" defaultValue={os?.kernel} maxLength={120} />
            </label>
            <label>
              Graphics driver version
              <input name="driver" defaultValue={os?.driver} maxLength={120} />
            </label>
            <label>
              Installed BIOS
              <input name="bios" defaultValue={options.bios} maxLength={120} />
            </label>
            <label>
              Motherboard revision
              <input
                name="revision"
                defaultValue={options.boardRevision}
                maxLength={120}
              />
            </label>
            {Object.entries(targets).map(([name, label]) => (
              <label key={name}>
                {label}
                <input
                  name={name}
                  type="number"
                  min={1}
                  max={1_000_000}
                  defaultValue={options[name as keyof typeof targets]?.value}
                />
              </label>
            ))}
            <label>
              Simultaneous regular monitors
              <input
                name="monitors"
                type="number"
                min={1}
                max={16}
                defaultValue={display?.quantity}
              />
            </label>
            <label>
              Display connection
              <select
                name="connection"
                defaultValue={display?.connections?.[0] ?? ""}
              >
                <option value="">Any documented output</option>
                <option>HDMI</option>
                <option value="DP">DisplayPort</option>
                <option>USB-C DP Alt Mode</option>
                <option>Thunderbolt video</option>
                <option>USB4 video</option>
              </select>
            </label>
            <label>
              Width (pixels)
              <input
                name="width"
                type="number"
                min={1}
                max={16384}
                defaultValue={display?.mode?.width}
              />
            </label>
            <label>
              Height (pixels)
              <input
                name="height"
                type="number"
                min={1}
                max={16384}
                defaultValue={display?.mode?.height}
              />
            </label>
            <label>
              Refresh rate (Hz)
              <input
                name="hz"
                type="number"
                min={1}
                max={1000}
                defaultValue={display?.mode?.hz}
              />
            </label>
            <label>
              CUDA toolkit version
              <input
                name="toolkit"
                defaultValue={options.cuda?.toolkit}
                maxLength={120}
              />
            </label>
          </div>
          <label className="checkbox-label">
            <input
              type="checkbox"
              name="cuda"
              defaultChecked={!!options.cuda}
            />{" "}
            Require CUDA
          </label>
          <label className="checkbox-label">
            <input
              type="checkbox"
              name="wacom"
              defaultChecked={options.peripherals?.some(
                (item) => item.deviceId === wacom,
              )}
            />{" "}
            Include Wacom One 14 pen display
          </label>
          <label className="checkbox-label">
            <input
              type="checkbox"
              name="converter"
              defaultChecked={options.adapters?.some(
                (item) => item.id === converter,
              )}
            />{" "}
            Wacom Converter Kit available
          </label>
        </>
      )}
      <div>
        <Button type="submit" variant="outline">
          Save compatibility requirements
        </Button>
      </div>
    </form>
  );
}
