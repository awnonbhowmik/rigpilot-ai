export interface AiProvider {
  readonly id: string;
  // Adapters return untrusted JSON. The interpreter validates it before returning suggestions.
  interpret(request: string, signal?: AbortSignal): Promise<unknown>;
}
