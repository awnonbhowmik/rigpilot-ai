export class QuotaExhaustedError extends Error {
  constructor() {
    super("Provider request quota exhausted");
    this.name = "QuotaExhaustedError";
  }
}

export function createRequestBudget<T>(
  options: { monthlyLimit: number; cacheTtlMs: number; cacheCapacity?: number },
  now = Date.now,
) {
  const { monthlyLimit, cacheTtlMs, cacheCapacity = 128 } = options;
  const cached = new Map<string, { result: T; expiresAt: number }>();
  const inFlight = new Map<string, Promise<T>>();
  let period = "";
  let requests = 0;

  async function run(key: string, load: () => Promise<T>): Promise<T> {
    const time = now();
    const activePeriod = new Date(time).toISOString().slice(0, 7);
    if (period !== activePeriod) {
      period = activePeriod;
      requests = 0;
      cached.clear();
    }
    const existing = cached.get(key);
    if (existing && existing.expiresAt > time) return existing.result;
    cached.delete(key);

    const pending = inFlight.get(key);
    if (pending) return pending;
    if (requests >= monthlyLimit) throw new QuotaExhaustedError();
    requests += 1;

    const task = Promise.resolve()
      .then(load)
      .then((result) => {
        if (cacheTtlMs > 0 && cacheCapacity > 0 && period === activePeriod) {
          cached.set(key, { result, expiresAt: now() + cacheTtlMs });
          if (cached.size > cacheCapacity) {
            const oldest = cached.keys().next();
            if (!oldest.done) cached.delete(oldest.value);
          }
        }
        return result;
      })
      .finally(() => inFlight.delete(key));
    inFlight.set(key, task);
    return task;
  }

  return { run };
}
