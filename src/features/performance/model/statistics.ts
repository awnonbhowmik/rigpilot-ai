export function aggregate(values: readonly number[]) {
  if (
    !values.length ||
    values.some((value) => !Number.isFinite(value) || value <= 0)
  )
    throw new RangeError("Benchmark samples must be positive and finite.");
  const ordered = [...values].sort((a, b) => a - b);
  const count = ordered.length;
  function percentile(fraction: number) {
    const i = (count - 1) * fraction;
    const a = ordered[Math.floor(i)];
    return a + (ordered[Math.ceil(i)] - a) * (i % 1);
  }
  let mean = 0;
  let squaredDeviation = 0;
  for (const [index, value] of ordered.entries()) {
    const delta = value - mean;
    mean += delta / (index + 1);
    squaredDeviation += delta * (value - mean);
  }
  return {
    count,
    min: ordered[0],
    q1: percentile(0.25),
    median: percentile(0.5),
    q3: percentile(0.75),
    max: ordered[count - 1],
    mean: Math.max(ordered[0], Math.min(mean, ordered[count - 1])),
    standardDeviation:
      count < 2 ? 0 : Math.sqrt(Math.max(0, squaredDeviation) / (count - 1)),
  };
}
