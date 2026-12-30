"use client";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { privateArchive, type Archive } from "@/features/owner/model/model";
import { trackingRequest } from "./client";
import { download, parseForm } from "./shared";

type Preview = {
  counts: Record<string, number>;
  skipped: number;
  applied: boolean;
};
function cell(value: string | number | null | undefined) {
  const sanitized = String(value ?? "");
  return `"${(/^[\s]*[=+\-@]|^[\t\r\n]/.test(sanitized) ? "'" + sanitized : sanitized).replaceAll('"', '""')}"`;
}
export function PortabilityWorkspace() {
  const [file, setFile] = useState<Archive>();
  const [preview, setPreview] = useState<Preview>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  async function exportData(csv: boolean) {
    setError("");
    setBusy(true);
    try {
      const result = await trackingRequest<Archive>("view=export");
      if (csv) {
        const rows = [
          [
            "Component",
            "Retailer",
            "Seller",
            "Condition",
            "Price cents",
            "Shipping cents",
            "Observed at",
            "Source",
          ],
          ...result.observations.map(({ data }) => [
            data.component.name,
            data.retailerId,
            data.seller,
            data.condition,
            data.itemCents,
            data.shippingCents,
            data.observedAt,
            data.source,
          ]),
        ];
        download(
          "rigpilot-owner-observations.csv",
          rows.map((row) => row.map(cell).join(",")).join("\r\n"),
          "text/csv",
        );
      } else
        download(
          "rigpilot-private-workspace.json",
          JSON.stringify(result),
          "application/json",
        );
      setStatus("Export downloaded.");
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "The export failed.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function inspect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setStatus("");
    setPreview(undefined);
    setFile(undefined);
    const raw = new FormData(event.currentTarget).get("file");
    if (!(raw instanceof File) || !raw.size || raw.size > 2 * 1024 * 1024) {
      setError("Choose a private workspace JSON file smaller than 2 MiB.");
      return;
    }
    setBusy(true);
    try {
      const archive = parseForm(privateArchive, JSON.parse(await raw.text()));
      setPreview(
        await trackingRequest<Preview>("", { op: "preview-import", archive }),
      );
      setFile(archive);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Unable to validate the archive.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function apply() {
    if (!file || !preview || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await trackingRequest<Preview>("", {
        op: "import",
        archive: file,
        confirm: true,
      });
      setStatus(
        `Imported ${Object.values(result.counts).reduce((total, count) => total + count, 0)} records and skipped ${result.skipped}.`,
      );
      setPreview(undefined);
      setFile(undefined);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Import failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="tracking-stack">
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      {status && <p role="status">{status}</p>}
      <Card className="feature-card">
        <h2>Export personal records</h2>
        <p>
          The archive contains builds and revisions, inventory, purchases,
          watches, owner price observations, systems, measurements, and energy
          and ownership scenarios. Keep the downloaded file private.
        </p>
        <div className="draft-controls">
          <Button disabled={busy} onClick={() => void exportData(false)}>
            Export workspace JSON
          </Button>
          <Button
            disabled={busy}
            variant="outline"
            onClick={() => void exportData(true)}
          >
            Export observations CSV
          </Button>
        </div>
      </Card>
      <Card className="feature-card">
        <h2>Import personal records</h2>
        <p>
          Review new records and skipped duplicates before adding them. Existing
          records keep their current values.
        </p>
        <form
          className="feature-form"
          onSubmit={(event) => void inspect(event)}
        >
          <label>
            Workspace JSON
            <input
              name="file"
              type="file"
              accept=".json,application/json"
              required
            />
          </label>
          <div>
            <Button type="submit" disabled={busy}>
              Preview import
            </Button>
          </div>
        </form>
        {preview && (
          <div>
            <ul>
              {Object.entries(preview.counts).map(([type, count]) => (
                <li key={type}>
                  {type} · {count}
                </li>
              ))}
            </ul>
            <p>
              Skipped existing records or dependent links · {preview.skipped}
            </p>
            <Button type="button" onClick={() => void apply()} disabled={busy}>
              Confirm import
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
