import type { AiProvider } from "./provider";
import { AiError } from "./errors";
import { providerOutputSchema } from "./requirements";

export async function interpretWith(
  provider: AiProvider,
  request: string,
  signal?: AbortSignal,
) {
  const result = await provider.interpret(request, signal);
  const parsed = providerOutputSchema.safeParse(result);
  if (!parsed.success) throw new AiError("response");
  return parsed.data;
}
