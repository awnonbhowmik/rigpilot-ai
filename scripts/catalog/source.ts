import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { promisify } from "node:util";
import manifest from "../../data/buildcores/manifest.json";

const exec = promisify(execFile);

export async function openPinnedSource(directory: string) {
  async function read(path: string) {
    const { stdout } = await exec(
      "git",
      ["-C", directory, "show", `${manifest.revision}:${path}`],
      { maxBuffer: 512 * 1024 },
    );
    return stdout;
  }
  const checks = [
    ["LICENSE.txt", manifest.licenseSha256],
    ["NOTICE.md", manifest.noticeSha256],
  ];
  for (const [path, expected] of checks) {
    const content = await read(path);
    if (createHash("sha256").update(content).digest("hex") !== expected) {
      throw new Error(
        "The pinned upstream license or notice failed verification",
      );
    }
  }
  return read;
}

export async function fullPinnedPaths(directory: string) {
  const { stdout } = await exec(
    "git",
    [
      "-C",
      directory,
      "ls-tree",
      "-r",
      "-z",
      manifest.revision,
      "--",
      "open-db",
    ],
    { maxBuffer: 12 * 1024 * 1024 },
  );
  const paths = stdout.split("\0").flatMap((entry) => {
    const match =
      /^100(?:644|755) blob [a-f0-9]+\t(open-db\/(?:CPU|GPU|Motherboard|RAM|Storage|PSU|PCCase|CPUCooler)\/[a-f0-9-]{36}\.json)$/.exec(
        entry,
      );
    return match ? [match[1]] : [];
  });
  if (!paths.length || paths.length > 40_000)
    throw new Error(
      "The pinned upstream catalog is outside the supported full-import scope",
    );
  return paths;
}
