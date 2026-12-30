"use client";

import { type FormEvent } from "react";
import { ArrowRight, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  requestText,
  workstationExample,
  type Mode,
} from "@/lib/ai/requirements";
import { geminiPrivacy, minimizeCloudInput } from "@/lib/ai/privacy";
import { workloadNames } from "@/lib/ai/profiles";
import {
  ProviderAvailability,
  type useAiSettings,
} from "./ai-provider-settings";

export const modeNames: Record<Mode, string> = {
  deterministic: "Rule-based interpretation",
  ollama: "Local Ollama",
  gemini: "Cloud Gemini",
};
export function RequirementRequest({
  text,
  setText,
  onSubmit,
  reset,
  revise,
  hasPreviousBrief,
  mode,
  setMode,
  cloudConsent,
  setCloudConsent,
  settings,
  providerError,
  pending,
  error,
  warning,
}: {
  text: string;
  setText: (text: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  reset: () => void;
  revise: () => void;
  hasPreviousBrief: boolean;
  mode: Mode;
  setMode: (mode: Mode) => void;
  cloudConsent: boolean;
  setCloudConsent: (consent: boolean) => void;
  settings: ReturnType<typeof useAiSettings>["settings"];
  providerError: string;
  pending: boolean;
  error: string;
  warning: string;
}) {
  return (
    <Card className="feature-card">
      <h2>
        <Sparkles size={19} /> Describe your build
      </h2>
      <form className="feature-form" onSubmit={onSubmit}>
        <label>
          What do you need this PC to do?
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            name="notes"
            rows={6}
            maxLength={1500}
            minLength={3}
            required
            placeholder="Describe your budget, workloads, displays and hardware priorities."
          />
        </label>
        <div className="draft-controls">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setText(workstationExample)}
          >
            Use workstation example
          </Button>
          <label>
            Other build presets{" "}
            <select
              defaultValue=""
              onChange={(event) => {
                if (event.target.value) setText(event.target.value);
                event.target.value = "";
              }}
            >
              <option value="">Choose a starting brief</option>
              <option value="An office PC under $500 for web and documents on Windows. Use 16 GB RAM, a 500 GB SSD, integrated graphics, one monitor and a compact case.">
                Office PC
              </option>
              <option value="A gaming PC under $850 for 1080p gaming on Windows. Use 32 GB RAM, a 1 TB SSD, a dedicated GPU and one monitor.">
                1080p gaming PC
              </option>
              <option value="A Linux CUDA workstation under $1100 with 64 GB RAM, a 1 TB SSD, a dedicated NVIDIA GPU and two monitors. Prefer energy efficiency.">
                CUDA workstation
              </option>
              <option value="A compact Linux home NAS under $650, with 16 GB RAM, two 4 TB drives, a small boot SSD, integrated graphics and low idle power.">
                Home NAS
              </option>
            </select>
          </label>
          <Button type="button" size="sm" variant="ghost" onClick={reset}>
            Reset interpretation
          </Button>
          {hasPreviousBrief && (
            <Button type="button" size="sm" variant="ghost" onClick={revise}>
              Revise saved brief
            </Button>
          )}
        </div>
        <div className="form-columns">
          <label>
            Budget (USD)
            <input
              name="budget"
              inputMode="decimal"
              maxLength={20}
              placeholder="Optional ceiling"
            />
          </label>
          <label>
            Primary workload
            <select name="primary">
              <option value="">Infer from request</option>
              {Object.entries(workloadNames).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <details>
          <summary>Choose secondary workloads</summary>
          <fieldset className="ai-inline-choices">
            <legend>Secondary workloads</legend>
            {Object.entries(workloadNames).map(([value, label]) => (
              <label className="checkbox-label" key={value}>
                <input type="checkbox" name="secondary" value={value} /> {label}
              </label>
            ))}
          </fieldset>
        </details>
        <label>
          Interpretation provider
          <select
            value={mode}
            onChange={(event) => {
              const choice = event.target.value as Mode;
              if (Object.hasOwn(modeNames, choice)) {
                setMode(choice);
                setCloudConsent(false);
              }
            }}
          >
            <option value="deterministic">{modeNames.deterministic}</option>
            <option value="ollama" disabled={!settings?.ollama.available}>
              {modeNames.ollama}
            </option>
            <option value="gemini" disabled={!settings?.gemini.available}>
              {modeNames.gemini}
            </option>
          </select>
        </label>
        <ProviderAvailability settings={settings} />
        {settings?.gemini.quota && (
          <p className="muted">
            {Math.max(
              0,
              settings.gemini.quota.usage.day.limit -
                settings.gemini.quota.usage.day.used,
            )}{" "}
            cloud requests remaining today.
          </p>
        )}
        {providerError && <p role="status">{providerError}</p>}
        {mode === "gemini" && (
          <div className="feature-output">
            <p>
              {geminiPrivacy}{" "}
              <a href="https://aistudio.google.com/docs/terms">
                Google API terms
              </a>
              .
            </p>
            {requestText.safeParse(text).success && (
              <details>
                <summary>Review cloud data</summary>
                <pre className="compatibility-specs">
                  {minimizeCloudInput(text)}
                </pre>
              </details>
            )}
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={cloudConsent}
                onChange={(event) => setCloudConsent(event.target.checked)}
              />{" "}
              Send this minimized request to Gemini
            </label>
          </div>
        )}
        <div>
          <Button type="submit" disabled={pending}>
            {pending ? "Interpreting requirements…" : "Interpret Requirements"}{" "}
            <ArrowRight size={17} />
          </Button>
        </div>
      </form>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {warning && <p role="status">{warning}</p>}
    </Card>
  );
}
