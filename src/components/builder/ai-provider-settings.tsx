"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { AiSettings } from "@/lib/ai/owner";
import { geminiPrivacy } from "@/lib/ai/privacy";

const route = "/api/owner/ai";
export async function aiRequest<T>(suffix: string, options?: RequestInit) {
  const answer = await fetch(`${route}/${suffix}`, {
    cache: "no-store",
    credentials: "same-origin",
    ...options,
    headers: { "Content-Type": "application/json", ...options?.headers },
  });
  const json = await answer.json();
  if (!answer.ok)
    throw new Error(
      typeof json.error === "string"
        ? json.error
        : "The private AI workspace is unavailable.",
    );
  return json as T;
}
export function useAiSettings(owner: boolean) {
  const [settings, setSettings] = useState<AiSettings>();
  const [error, setError] = useState("");
  useEffect(() => {
    if (!owner) return;
    const abort = new AbortController();
    aiRequest<AiSettings>("settings", { signal: abort.signal })
      .then(setSettings)
      .catch((error: unknown) => {
        if (!abort.signal.aborted)
          setError(
            error instanceof Error
              ? error.message
              : "Provider status unavailable.",
          );
      });
    return () => abort.abort();
  }, [owner]);
  return { settings, setSettings, error, setError };
}

export function ProviderAvailability({ settings }: { settings?: AiSettings }) {
  return (
    <ul className="ai-provider-status">
      <li>Rule-based interpretation available.</li>
      <li>
        {settings?.ollama.available
          ? `Local Ollama available (${settings.ollama.model}).`
          : settings?.ollama.local
            ? "Local Ollama model unavailable."
            : "Ollama requires a signed-in owner and a local development session."}
      </li>
      <li>
        {settings?.gemini.available
          ? `Gemini available (${settings.gemini.model}).`
          : "Gemini disabled for this personal workspace."}
      </li>
    </ul>
  );
}

export function AiProviderSettings({ owner }: { owner: boolean }) {
  const { settings, setSettings, error, setError } = useAiSettings(owner);
  const [pending, setPending] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const current = settings?.gemini;
  async function change(enabled: boolean) {
    setPending(true);
    setError("");
    try {
      setSettings(
        await aiRequest<AiSettings>("settings", {
          method: "POST",
          body: JSON.stringify({ enabled, acknowledged }),
        }),
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Provider setting unavailable.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <Card className="feature-card feature-output">
      <h2>AI interpretation</h2>
      <ProviderAvailability settings={settings} />
      <p className="muted">
        Default provider is rule-based. The AI Builder lets you select an
        available provider for each interpretation.
      </p>
      <p>
        {geminiPrivacy}{" "}
        <a href="https://aistudio.google.com/docs/terms">Google API terms</a>.
      </p>
      {owner && current && (
        <>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={acknowledged}
              disabled={current.policyHold}
              onChange={(event) => setAcknowledged(event.target.checked)}
            />
            I reviewed the Gemini data policy and confirmed an eligible unbilled
            project.
          </label>
          <div>
            <Button
              variant="outline"
              type="button"
              disabled={
                pending ||
                (!current.quota?.enabled &&
                  (current.policyHold || !acknowledged || !current.model))
              }
              onClick={() => void change(!current.quota?.enabled)}
            >
              {current.quota?.enabled ? "Disable cloud AI" : "Enable cloud AI"}
            </Button>
          </div>
          {current.model && <p>Configured Gemini model {current.model}</p>}
          {current.quota ? (
            <dl className="detail-list">
              {(["minute", "day", "month"] as const).map((window) => {
                const usage = current.quota!.usage[window];
                return (
                  <div key={window}>
                    <dt>{window} requests</dt>
                    <dd>
                      {usage.used} used, {Math.max(0, usage.limit - usage.used)}{" "}
                      remaining
                      {usage.reset && (
                        <>
                          {" "}
                          · resets{" "}
                          <time dateTime={usage.reset}>
                            {new Date(usage.reset).toLocaleString()}
                          </time>
                        </>
                      )}
                    </dd>
                  </div>
                );
              })}
              {current.quota.cooldownUntil && (
                <div>
                  <dt>Cooldown until</dt>
                  <dd>
                    {new Date(current.quota.cooldownUntil).toLocaleString()}
                  </dd>
                </div>
              )}
            </dl>
          ) : (
            <p className="muted">Persistent AI usage is unavailable.</p>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </Card>
  );
}
