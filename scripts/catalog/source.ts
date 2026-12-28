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
