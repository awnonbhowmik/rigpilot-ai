import { z } from "zod";
import type { AiProvider } from "../provider";
import { AiError } from "../errors";
import { outputJsonSchema, systemPrompt } from "../prompt";
import { providerContent, providerJson } from "./transport";

const models = z.object({
  models: z
    .array(
      z.object({
        name: z.string(),
        size: z.int().nonnegative().optional(),
        remote_model: z.string().optional(),
        remote_host: z.string().optional(),
      }),
    )
    .max(200),
});
const answer = z.object({
  done: z.literal(true),
  done_reason: z.literal("stop").optional(),
  message: z.object({
    role: z.literal("assistant"),
    content: z.string().max(16_384),
  }),
});
export function localEndpoint(value: string) {
  const match = /^http:\/\/127\.0\.0\.1:(\d{4,5})\/?$/.exec(value);
  const port = Number(match?.[1]);
  if (!match || port < 1024 || port > 65535) return undefined;
  return new URL(`http://127.0.0.1:${port}`);
}

export function createOllamaProvider(
  config: { origin: URL; model: string; timeout: number },
  fetcher: typeof fetch = fetch,
): AiProvider & { available: () => Promise<boolean> } {
  const origin = localEndpoint(config.origin.href);
  if (
    !origin ||
    !/^[\w][\w.:-]{0,79}$/.test(config.model) ||
    /cloud/i.test(config.model)
  )
    throw new AiError("disabled");
  return {
    id: "ollama",
    async available() {
      try {
        const response = models.parse(
          await providerJson(
            new URL("/api/tags", origin),
            {},
            fetcher,
            1_500,
            65_536,
          ),
        );
        return response.models.some(
          ({ name, size, remote_model, remote_host }) =>
            (size ?? 0) > 0 &&
            !remote_model &&
            !remote_host &&
            (name === config.model || name === `${config.model}:latest`),
        );
      } catch {
        return false;
      }
    },
    async interpret(request, signal) {
      if (!(await this.available())) throw new AiError("unavailable");
      const response = await providerJson(
        new URL("/api/chat", origin),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: config.model,
            stream: false,
            think: false,
            keep_alive: 0,
            format: outputJsonSchema,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: request },
            ],
            options: { temperature: 0, num_ctx: 4096, num_predict: 768 },
          }),
        },
        fetcher,
        config.timeout,
        32_768,
        signal,
      );
      const parsed = answer.safeParse(response);
      if (!parsed.success) throw new AiError("response");
      return providerContent(parsed.data.message.content);
    },
  };
}
