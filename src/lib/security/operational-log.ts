import { randomUUID } from "node:crypto";

type Service =
  "auth" | "retailer" | "ai" | "private-workspace" | "performance-workspace";
type Category =
  | "database"
  | "unavailable"
  | "provider"
  | "timeout"
  | "quota"
  | "response"
  | "callback-rejected";
const recent = new Map<string, { time: number; id: string }>();

export function operationalFailure(service: Service, category: Category) {
  const key = service + ":" + category;
  const now = Date.now();
  const previous = recent.get(key);
  if (previous && now - previous.time < 30_000) return previous.id;
  const id = randomUUID();
  recent.set(key, { time: now, id });
  if (process.env.NODE_ENV === "production")
    console.warn(
      JSON.stringify({ event: "service_failure", service, category, id }),
    );
  return id;
}
