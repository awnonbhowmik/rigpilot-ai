"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Settings2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  readPreferences,
  RetailerPreferenceFields,
} from "@/components/layout/retailer-settings";
import { ownerRequest, type OwnerSettings as Settings } from "./client";

function utc(date: string) {
  return (
    new Intl.DateTimeFormat("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "UTC",
    }).format(new Date(date)) + " UTC"
  );
}

export function UsageSummary({ settings }: { settings: Settings }) {
  return (
    <dl className="detail-list">
      <div>
        <dt>Live provider</dt>
        <dd>
          {settings.enabled && settings.configured ? "Enabled" : "Disabled"}
        </dd>
      </div>
      <div>
        <dt>SerpApi configuration</dt>
        <dd>
          {settings.configured
            ? "Configured"
            : "Live environment disabled or API key missing"}
        </dd>
      </div>
      <div>
        <dt>Hourly allowance</dt>
        <dd>
          {settings.hourly.used} used · {settings.hourly.remaining} remaining
          <br />
          <small>Resets {utc(settings.hourly.resetsAt)}</small>
        </dd>
      </div>
      <div>
        <dt>Monthly allowance</dt>
        <dd>
          {settings.monthly.used} used · {settings.monthly.remaining} remaining
          <br />
          <small>Resets {utc(settings.monthly.resetsAt)}</small>
        </dd>
      </div>
      <div>
        <dt>AI requests</dt>
        <dd>0 · disabled</dd>
      </div>
      {settings.cooldownUntil && (
        <div>
          <dt>Upstream cooldown</dt>
          <dd>{utc(settings.cooldownUntil)}</dd>
        </div>
      )}
    </dl>
  );
}

export function OwnerRetailerSettings() {
  const [settings, setSettings] = useState<Settings>();
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    ownerRequest<Settings>("settings", undefined, controller.signal).then(
      setSettings,
      (error: Error) => {
        if (controller.signal.aborted) return;
        setFailed(true);
        setMessage(error.message);
      },
    );
    return () => controller.abort();
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const result = readPreferences(data);
    if (!result.success) {
      setFailed(true);
      setMessage("Check the retailer, condition, ZIP and shipping settings.");
      return;
    }
    setSaving(true);
    try {
      const saved = await ownerRequest<Settings>("settings", {
        enabled: data.has("enabled"),
        cacheSeconds: Number(data.get("cache")),
        preferences: result.data,
      });
      setSettings(saved);
      setFailed(false);
      setMessage("Owner retailer settings saved.");
    } catch (error) {
      setFailed(true);
      setMessage(
        error instanceof Error ? error.message : "Settings are unavailable.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="feature-card">
      <h2>
        <Settings2 size={19} /> Private retailer settings
      </h2>
      {settings ? (
        <>
          <Badge tone="accent">RigPilot usage</Badge>
          <UsageSummary settings={settings} />
          <form
            className="feature-form"
            key={JSON.stringify(settings.preferences)}
            onSubmit={save}
          >
            <label className="checkbox-label">
              <input
                type="checkbox"
                name="enabled"
                defaultChecked={settings.enabled}
              />{" "}
              Enable retailer requests
            </label>
            <label>
              Search cache freshness (seconds)
              <input
                name="cache"
                type="number"
                required
                min="0"
                max="900"
                step="1"
                disabled={!settings.retentionAllowed}
                defaultValue={settings.cacheSeconds}
              />
            </label>
            {!settings.retentionAllowed && (
              <p className="muted">
                Provider result storage is disabled in this deployment.
              </p>
            )}
            <RetailerPreferenceFields preferences={settings.preferences} />
            <div>
              <Button type="submit" disabled={saving}>
                Save owner settings
              </Button>
            </div>
          </form>
        </>
      ) : (
        !message && <p role="status">Loading private settings…</p>
      )}
      {message && (
        <p
          role={failed ? "alert" : "status"}
          className={failed ? "form-error" : "muted"}
        >
          {message}
        </p>
      )}
    </Card>
  );
}
