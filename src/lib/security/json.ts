export async function readLimitedJson(
  input: Request | Response,
  limit: number,
): Promise<unknown> {
  const length = input.headers.get("content-length");
  if (length !== null && Number(length) > limit)
    throw new Error("Body too large");
  const reader = input.body?.getReader();
  if (!reader) throw new Error("Body unavailable");
  let size = 0;
  const decoder = new TextDecoder();
  const chunks: string[] = [];
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new Error("Body too large");
      }
      chunks.push(decoder.decode(value, { stream: true }));
    }
    return JSON.parse(chunks.join("") + decoder.decode()) as unknown;
  } finally {
    reader.releaseLock();
  }
}
