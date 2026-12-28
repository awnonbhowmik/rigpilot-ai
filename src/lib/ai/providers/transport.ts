import { readLimitedJson } from "@/lib/security/json";
import { AiError } from "../errors";

export async function providerJson(
  url: URL,
  init: RequestInit,
  fetcher: typeof fetch,
  timeout: number,
  limit: number,
  incoming?: AbortSignal,
) {
  const deadline = AbortSignal.timeout(timeout);
  const signal = incoming ? AbortSignal.any([deadline, incoming]) : deadline;
  try {
    const response = await fetcher(url, {
      ...init,
      cache: "no-store",
      redirect: "error",
      signal,
    });
    if (response.status === 429) {
      const header = response.headers.get("retry-after");
      const seconds =
        header !== null && /^\d{1,5}$/.test(header)
          ? Math.min(3600, Math.max(30, Number(header)))
          : 90;
      await response.body?.cancel().catch(() => {});
      throw new AiError("cooldown", seconds);
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      throw new AiError("unavailable");
    }
    return await readLimitedJson(response, limit).catch(() => {
      if (deadline.aborted) throw new AiError("timeout");
      throw new AiError("response");
    });
  } catch (error) {
    if (error instanceof AiError) throw error;
    if (deadline.aborted) throw new AiError("timeout");
    throw new AiError("unavailable");
  }
}

export function providerContent(raw: string) {
  if (Buffer.byteLength(raw) > 16_384) throw new AiError("response");
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new AiError("response");
  }
}
