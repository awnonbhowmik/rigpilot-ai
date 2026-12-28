import { z } from "zod";
import type { AiProvider } from "../provider";
import { AiError } from "../errors";
import { outputJsonSchema, systemPrompt } from "../prompt";
import { schemaVersion } from "../requirements";
import { providerContent, providerJson } from "./transport";

const answer = z.object({
  candidates: z
    .array(
      z.object({
        finishReason: z.literal("STOP"),
        content: z.object({
          parts: z
            .array(
              z.object({
                text: z.string().max(16_384),
                thought: z.boolean().optional(),
              }),
            )
            .min(1)
            .max(8),
        }),
      }),
    )
    .length(1),
});
export const geminiOutputTokens = 768;

export function createGeminiProvider(
  config: { model: string; allowedModels: readonly string[]; key: string },
  fetcher: typeof fetch = fetch,
): AiProvider {
  if (
    !config.allowedModels.includes(config.model) ||
    !/^gemini-[a-z0-9][a-z0-9.-]{1,60}$/.test(config.model) ||
    /(?:preview|experimental|latest|image|tts|live)/.test(config.model)
  )
    throw new AiError("disabled");
  const jsonSchema = { ...outputJsonSchema };
  delete jsonSchema.$schema;
  const responseSchema = {
    ...jsonSchema,
    properties: {
      ...jsonSchema.properties,
      version: { type: "string", enum: [schemaVersion] },
    },
  };
  const endpoint = new URL(
    `https://generativelanguage.googleapis.com/v1beta/models/${config.model}:generateContent`,
  );
  return {
    id: "gemini",
    async interpret(request, signal) {
      const response = await providerJson(
        endpoint,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": config.key,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: "user", parts: [{ text: request }] }],
            generationConfig: {
              temperature: 0,
              candidateCount: 1,
              maxOutputTokens: geminiOutputTokens,
              thinkingConfig: { thinkingBudget: 0 },
              responseMimeType: "application/json",
              responseJsonSchema: responseSchema,
            },
          }),
        },
        fetcher,
        12_000,
        32_768,
        signal,
      );
      const parsed = answer.safeParse(response);
      if (!parsed.success) throw new AiError("response");
      return providerContent(
        parsed.data.candidates[0].content.parts
          .filter(({ thought }) => !thought)
          .map(({ text }) => text)
          .join(""),
      );
    },
  };
}
