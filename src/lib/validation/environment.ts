import { z } from "zod";

const emptyToUndefined = (value: unknown) => (value === "" ? undefined : value);
const optionalSecret = z.preprocess(
  emptyToUndefined,
  z.string().min(1).optional(),
);
const setting = (max: number, initial = 0) =>
  z.preprocess(
    emptyToUndefined,
    z
      .string()
      .regex(/^\d+$/)
      .transform(Number)
      .pipe(z.int().max(max))
      .default(initial),
  );
const databaseUrl = z.preprocess(
  emptyToUndefined,
  z.url({ protocol: /^(postgres|postgresql)$/ }).optional(),
);
const environmentSchema = z.object({
  RIGPILOT_MODE: z.literal("demo").default("demo"),
  AI_MONTHLY_REQUEST_LIMIT: setting(100, 100),
  AI_MINUTE_REQUEST_LIMIT: setting(2, 2),
  AI_DAILY_REQUEST_LIMIT: setting(10, 10),
  AI_MINUTE_TOKEN_LIMIT: setting(16000, 16000),
  AI_CLOUD_ENABLED: z.enum(["true", "false"]).default("false"),
  GEMINI_FREE_TIER_VERIFIED: z.enum(["true", "false"]).default("false"),
  GEMINI_FREE_RPM: setting(100),
  GEMINI_FREE_RPD: setting(1000),
  GEMINI_FREE_TPM: setting(2000000),
  GEMINI_MODEL: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .regex(/^gemini-[a-z0-9.-]{3,65}$/)
      .optional(),
  ),
  GEMINI_ALLOWED_MODELS: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .max(600)
      .regex(/^[a-z0-9., -]+$/)
      .optional(),
  ),
  OLLAMA_LOCAL_ONLY_CONFIRMED: z.enum(["true", "false"]).default("false"),
  OLLAMA_MODEL: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .regex(/^[\w][\w.:-]{0,79}$/)
      .optional(),
  ),
  OLLAMA_TIMEOUT_MS: setting(30000, 20000).refine((value) => value >= 1000),
  RETAILER_MONTHLY_REQUEST_LIMIT: setting(200, 200),
  RETAILER_HOURLY_REQUEST_LIMIT: setting(20, 20),
  RETAILER_MAX_RESULTS: setting(24, 16).refine((value) => value >= 1),
  RETAILER_LIVE_ENABLED: z.enum(["true", "false"]).default("false"),
  RETAILER_RESULT_RETENTION: z.enum(["normalized", "none"]).default("none"),
  PRIVATE_DATABASE_URL: databaseUrl,
  AUTH_BASE_URL: z.preprocess(
    emptyToUndefined,
    z.url({ protocol: /^https?$/ }).optional(),
  ),
  AUTH_SECRET: z.preprocess(emptyToUndefined, z.string().min(32).optional()),
  GITHUB_CLIENT_ID: optionalSecret,
  GITHUB_CLIENT_SECRET: optionalSecret,
  OWNER_GITHUB_ID: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .regex(/^[1-9][0-9]{0,19}$/)
      .optional(),
  ),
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
