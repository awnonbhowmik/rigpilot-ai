import { createHash } from "node:crypto";
import { normalizeSearch } from "@/features/catalog/model/categories";
import type { Component } from "@/types/domain";
import {
  displaySpec,
  specifications,
} from "@/features/catalog/model/specifications";
import { normalizeOpenDbRecord } from "./normalize";

export type ImportIssue = {
  category: string;
  path: string;
  position: number;
  kind: "duplicate" | "incomplete" | "rejected";
  reason: string;
};
export type ImportOutcome = {
  imported: number;
  updated: number;
  unchanged: number;
};
export type ImportTarget = {
  write(parts: Component[]): Promise<ImportOutcome>;
  issues(issues: ImportIssue[]): Promise<void>;
};
export type ImportSummary = ImportOutcome & {
  duplicate: number;
  rejected: number;
  incomplete: number;
  byCategory: Partial<Record<Component["kind"], number>>;
};

const batchSize = 64;

function fingerprint(part: Component) {
  if (!part.manufacturer || !part.modelNumbers?.length) return undefined;
  const facts = {
    ...part,
    id: undefined,
    source: undefined,
    productUrl: undefined,
    name: normalizeSearch(part.name),
    manufacturer: normalizeSearch(part.manufacturer),
    modelNumbers: part.modelNumbers.map(normalizeSearch).sort(),
  };
  return createHash("sha256").update(JSON.stringify(facts)).digest("hex");
}

export async function processCatalog(
  paths: Iterable<string>,
  read: (path: string) => Promise<string>,
  target: ImportTarget,
) {
  const summary: ImportSummary = {
    imported: 0,
    updated: 0,
    unchanged: 0,
    duplicate: 0,
    rejected: 0,
    incomplete: 0,
    byCategory: {},
  };
  const seen = new Set<string>();
  const fingerprints = new Set<string>();
  let parts: Component[] = [];
  let issues: ImportIssue[] = [];
  let position = 0;
  async function flush() {
    if (parts.length) {
      const result = await target.write(parts);
      summary.imported += result.imported;
      summary.updated += result.updated;
      summary.unchanged += result.unchanged;
    }
    if (issues.length) await target.issues(issues);
    parts = [];
    issues = [];
  }

  for (const path of paths) {
    position += 1;
    let part: Component | undefined;
    const category = path.split("/")[1] ?? "unknown";
    function issue(kind: ImportIssue["kind"], reason: string) {
      summary[kind] += 1;
      issues.push({ path, position, category, kind, reason });
    }
    try {
      part = normalizeOpenDbRecord(path, JSON.parse(await read(path)));
    } catch {
      issue(
        "rejected",
        "Unreadable JSON, mismatched source ID, or invalid required fields",
      );
    }
    if (part) {
      const duplicateId = seen.has(part.id);
      const digest = fingerprint(part);
      seen.add(part.id);
      if (duplicateId || (digest && fingerprints.has(digest))) {
        issue(
          "duplicate",
          duplicateId
            ? "Repeated OpenDB record identifier"
            : "Identical normalized product and model numbers",
        );
      } else {
        if (digest) fingerprints.add(digest);
        summary.byCategory[part.kind] =
          (summary.byCategory[part.kind] ?? 0) + 1;
        const missing = specifications(part)
          .filter(({ value }) => displaySpec(value) === undefined)
          .map(({ field }) => field);
        if (!part.manufacturer) missing.push("manufacturer");
        if (missing.length) issue("incomplete", missing.join(", "));
        parts.push(part);
      }
    }
    if (parts.length >= batchSize || issues.length >= batchSize) await flush();
  }
  await flush();
  return summary;
}
