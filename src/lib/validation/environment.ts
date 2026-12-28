import { z } from "zod";

const emptyToUndefined = (value: unknown) => (value === "" ? undefined : value);
const optionalSecret = z.preprocess(
  emptyToUndefined,
  z.string().min(1).optional(),
);
const setting = (max: number) =>
  z.preprocess(
    emptyToUndefined,
    z
      .string()
      .regex(/^\d+$/)
      .transform(Number)
      .pipe(z.int().max(max))
      .default(0),
  );
const databaseUrl = z.preprocess(
  emptyToUndefined,
  z.url({ protocol: /^(postgres|postgresql)$/ }).optional(),
);
const environmentSchema = z.object({
  RIGPILOT_MODE: z.literal("demo").default("demo"),
  AI_MONTHLY_REQUEST_LIMIT: setting(1_000_000),
  RETAILER_MONTHLY_REQUEST_LIMIT: setting(1_000_000),
  PROVIDER_CACHE_TTL_SECONDS: setting(86_400),
  CATALOG_BACKEND: z.enum(["sample", "demo", "postgres"]).default("sample"),
  DATABASE_URL: databaseUrl,
  DATABASE_ADMIN_URL: databaseUrl,
  GEMINI_API_KEY: optionalSecret,
  SERPAPI_API_KEY: optionalSecret,
  OLLAMA_BASE_URL: z.preprocess(
    emptyToUndefined,
    z.url({ protocol: /^https?$/ }).optional(),
  ),
});

export function validateEnvironment(input: Record<string, string | undefined>) {
  const result = environmentSchema.safeParse(input);
  if (!result.success) {
    const keys = [
      ...new Set(result.error.issues.map(({ path }) => path.join("."))),
    ];
    throw new Error(`Invalid server environment settings: ${keys.join(", ")}`);
  }
  return result.data;
}
