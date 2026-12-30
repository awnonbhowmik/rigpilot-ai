import { createReadStream } from "node:fs";
import { stat, writeFile } from "node:fs/promises";
import { spawn, execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { createInterface } from "node:readline";
import { promisify } from "node:util";
import { parseArgs } from "node:util";
import { z } from "zod";
import { aggregate } from "@/features/performance/model/statistics";
import {
  blenderManifest,
  publicBenchmarks,
} from "@/features/performance/model/dataset";
import {
  hardwareMatcher,
  type HardwareMatch,
} from "@/features/performance/model/identity";
import { optimizerParts } from "@/features/catalog/model/optimizer-pool";
import { curatedParts } from "@/features/catalog/model/curated";
import { hardwarePlatform } from "@/features/catalog/model/discovery";
import type { Benchmark } from "@/types/domain";
import source from "../../data/benchmarks/blender-2026-12-28.json";
import { persistPilot } from "./store";

const manifest = blenderManifest.parse(source);
const run = promisify(execFile);
const stamp = z.iso.datetime({ offset: true });
const benchRow = z.object({
  benchmark_script: z.object({ label: z.string(), checksum: z.string() }),
  blender_version: z.object({ version: z.string(), build_hash: z.string() }),
  device_info: z.object({
    device_type: z.string(),
    num_cpu_threads: z.number().optional(),
    compute_devices: z
      .array(z.object({ name: z.string(), type: z.string() }))
      .min(1)
      .max(8),
  }),
  scene: z.object({ label: z.string(), checksum: z.string() }),
  stats: z.object({
    time_limit: z.number(),
    samples_per_minute: z.number().finite().positive().max(1e9),
  }),
  system_info: z.object({
    system: z.string(),
    machine: z.string(),
    bitness: z.string(),
    dist_name: z.string(),
    dist_version: z.string(),
    num_cpu_sockets: z.number().optional(),
  }),
  timestamp: stamp,
});
const submission = z.object({
  id: z.uuid(),
  data: z.array(z.unknown()).max(32),
});
const sha = (value: string) => createHash("sha256").update(value).digest("hex");

async function verifyArchive(archive: string) {
  if ((await stat(archive)).size !== manifest.archiveBytes)
    throw new Error("Archive size differs from the reviewed snapshot.");
  const digest = createHash("sha256");
  for await (const chunk of createReadStream(archive)) digest.update(chunk);
  if (digest.digest("hex") !== manifest.sha256)
    throw new Error("Archive hash differs from the reviewed source.");
  const license = await run("unzip", ["-p", archive, "LICENSE.txt"], {
    maxBuffer: 16_000,
  });
  if (!license.stdout.includes("CC0 1.0 Universal"))
    throw new Error("The archive license is not the reviewed CC0 license.");
}

export async function readBlender(archive: string) {
  await verifyArchive(archive);
  const matchedParts = new Map(
    [
      ...optimizerParts,
      ...curatedParts.filter((part) => hardwarePlatform(part) === "Desktop"),
    ].map((part) => [part.id, part]),
  );
  const match = hardwareMatcher([...matchedParts.values()]);
  type Group = {
    match: Exclude<HardwareMatch, string>;
    system: string;
    backend: string;
    first: string;
    last: string;
    values: number[];
    submissions: Set<string>;
    buildHash: string;
  };
  const groups = new Map<string, Group>();
  const counts = {
    submissions: 0,
    scoped: 0,
    matched: 0,
    ambiguous: 0,
    unmatched: 0,
    rejected: 0,
    duplicate: 0,
    lowSampleGroups: 0,
  };
  const member = spawn("unzip", ["-p", archive, manifest.member], {
    stdio: ["ignore", "pipe", "ignore"],
  });
  const done = new Promise<number | null>((resolve, reject) => {
    member.once("error", reject);
    member.once("close", resolve);
  });
  try {
    for await (const line of createInterface({
      input: member.stdout,
      crlfDelay: Infinity,
    })) {
      counts.submissions++;
      if (line.length > 512_000 || counts.submissions > 2_500_000)
        throw new Error("Archive exceeds the processing limits.");
      if (
        !line.includes(manifest.version) ||
        !line.includes(manifest.sceneHash)
      )
        continue;
      let obj: unknown;
      try {
        obj = JSON.parse(line);
      } catch {
        counts.rejected++;
        continue;
      }
      const envelope = submission.safeParse(obj);
      if (!envelope.success) {
        counts.rejected++;
        continue;
      }
      for (const entry of envelope.data.data) {
        const parsed = benchRow.safeParse(entry);
        if (!parsed.success) {
          counts.rejected++;
          continue;
        }
        const {
          benchmark_script: script,
          blender_version: version,
          device_info: di,
          scene,
          stats,
          system_info: system,
          timestamp,
        } = parsed.data;
        if (
          version.version !== manifest.version ||
          scene.checksum !== manifest.sceneHash ||
          scene.label !== manifest.scene ||
          script.label !== manifest.scriptVersion ||
          script.checksum !== manifest.scriptHash ||
          stats.time_limit !== manifest.seconds ||
          system.system !== "Linux" ||
          system.bitness !== "64bit" ||
          system.machine !== "x86_64" ||
          !manifest.systems.some(
            ({ distribution, version }) =>
              system.dist_name === distribution &&
              system.dist_version === version,
          )
        )
          continue;
        counts.scoped++;
        const device = di.compute_devices[0];
        if (
          di.compute_devices.length !== 1 ||
          di.device_type !== device.type ||
          (device.type === "CPU" && system.num_cpu_sockets !== 1)
        ) {
          counts.ambiguous++;
          continue;
        }
        const recognized = match(
          device.name,
          di.device_type,
          di.num_cpu_threads,
        );
        if (typeof recognized === "string") {
          counts[recognized]++;
          continue;
        }
        const platform = `${system.dist_name} ${system.dist_version}`;
        const key = JSON.stringify([
          recognized.identity.key,
          platform,
          di.device_type,
          version.build_hash,
        ]);
        const current = groups.get(key) ?? {
          match: recognized,
          system: platform,
          backend: di.device_type,
          first: timestamp,
          last: timestamp,
          values: [],
          submissions: new Set(),
          buildHash: version.build_hash,
        };
        if (current.submissions.has(envelope.data.id)) {
          counts.duplicate++;
          continue;
        }
        current.submissions.add(envelope.data.id);
        if (counts.matched >= 80_000)
          throw new Error("Matched sample limit exceeded.");
        counts.matched++;
        current.first = timestamp < current.first ? timestamp : current.first;
        current.last = timestamp > current.last ? timestamp : current.last;
        current.values.push(stats.samples_per_minute);
        groups.set(key, current);
      }
    }
    if ((await done) !== 0)
      throw new Error("Could not read the pinned archive member.");
  } finally {
    if (member.exitCode === null) member.kill();
  }
  let retainedSamples = 0;
  const records: Benchmark[] = [];
  for (const [key, group] of [...groups].sort(([a], [b]) =>
    a.localeCompare(b, "en"),
  )) {
    if (group.values.length < manifest.minimumSamples) {
      counts.lowSampleGroups++;
      continue;
    }
    const distribution = aggregate(group.values);
    retainedSamples += distribution.count;
    for (const componentId of group.match.ids.sort()) {
      const id = `blender-${sha(JSON.stringify([manifest.id, componentId, key])).slice(0, 32)}`;
      records.push({
        componentId,
        suite: "Blender Open Data",
        version: manifest.version,
        workload: "rendering",
        score: distribution.median,
        unit: "samples/min",
        source: {
          mode: "external",
          provider: "blender-open-data",
          reference: id,
          revision: manifest.id,
          url: manifest.page,
          license: manifest.license,
          retrievedAt: manifest.retrievedAt,
        },
        evidence: {
          id,
          classification: "community",
          identity: group.match.identity,
          dataRevision: manifest.id,
          protocol: {
            test: manifest.scene,
            backend: group.backend,
            os: "linux",
            osVersion: group.system,
            architecture: "x86-64",
            direction: "max",
            basis: "community-cohort",
            configuration: `Cycles ${group.buildHash} · script ${manifest.scriptVersion} · ${manifest.seconds}s`,
          },
          distribution,
          firstTestAt: group.first,
          lastTestAt: group.last,
        },
      });
    }
  }
  const validated = publicBenchmarks.parse(records);
  const coverage = Object.fromEntries(
    (["cpu", "gpu"] as const).map((kind) => [
      kind,
      {
        identities: new Set(
          validated
            .filter(({ evidence }) => evidence?.identity.kind === kind)
            .map(({ evidence }) => evidence!.identity.key),
        ).size,
        catalogParts: new Set(
          validated
            .filter(
              ({ evidence, componentId }) =>
                evidence?.identity.kind === kind &&
                componentId.startsWith("opendb-"),
            )
            .map(({ componentId }) => componentId),
        ).size,
      },
    ]),
  );
  return {
    records: validated,
    report: { ...counts, retainedSamples, coverage, records: validated.length },
  };
}

async function main() {
  const { values } = parseArgs({
    options: {
      archive: { type: "string" },
      snapshot: { type: "string" },
      local: { type: "string" },
      import: { type: "boolean" },
    },
  });
  if (!values.archive)
    throw new Error("Pass --archive pointing to the reviewed local ZIP.");
  if (values.local && !values.import)
    throw new Error("Pass --import to write benchmark aggregates.");
  const started = performance.now();
  const { records, report } = await readBlender(values.archive);
  if (values.snapshot)
    await writeFile(values.snapshot, JSON.stringify(records, null, 2) + "\n");
  const storage = values.import
    ? await persistPilot(manifest, records, report, values.local)
    : undefined;
  console.log(
    JSON.stringify(
      {
        ...report,
        storage,
        elapsedMs: Math.round(performance.now() - started),
      },
      null,
      2,
    ),
  );
}
main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : "Benchmark import failed.",
  );
  process.exitCode = 1;
});
