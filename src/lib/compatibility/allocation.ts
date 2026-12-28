type Resource = {
  id: string;
  shareGroup?: string;
  groups?: string[];
  disables?: string[];
};
type Choice<T extends Resource> = { value: T; conditional?: boolean };
type Demand<T extends Resource> = { id: string; choices: Choice<T>[] };
type Result = {
  status: "assigned" | "conditional" | "impossible" | "bounded";
  slots: string[];
};

const stateLimit = 4096;
export function allocate<T extends Resource>(
  demands: Demand<T>[],
  limits: readonly { id: string; limit: number }[] = [],
  conflicts?: (left: T, right: T) => boolean,
): Result {
  const ordered = demands
    .slice()
    .sort((a, b) => a.choices.length - b.choices.length);
  const byGroup = new Map(limits.map(({ id, limit }) => [id, limit]));
  let steps = 0;
  let fallback: string[] | undefined;
  const used: T[] = [];
  function search(index: number, conditional: boolean): string[] | undefined {
    if (index === ordered.length) {
      const slots = used.map(({ id }, i) => `${ordered[i].id} → ${id}`);
      if (conditional) {
        fallback ??= slots;
        return;
      }
      return slots;
    }
    for (const choice of ordered[index].choices) {
      if (++steps > stateLimit) return;
      const { value } = choice;
      if (
        used.some(
          (other) =>
            other.id === value.id ||
            value.disables?.includes(other.id) ||
            other.disables?.includes(value.id) ||
            conflicts?.(other, value),
        )
      )
        continue;
      const groups = [
        ...(value.groups ?? []),
        ...(value.shareGroup ? [value.shareGroup] : []),
      ];
      if (
        groups.some((group) => {
          const limit = byGroup.get(group);
          return (
            limit !== undefined &&
            used.filter(
              (item) =>
                item.shareGroup === group || item.groups?.includes(group),
            ).length >= limit
          );
        })
      )
        continue;
      used.push(value);
      const result = search(index + 1, conditional || !!choice.conditional);
      used.pop();
      if (result) return result;
    }
  }
  const slots = search(0, false);
  if (slots) return { status: "assigned", slots };
  if (fallback) return { status: "conditional", slots: fallback };
  return { status: steps > stateLimit ? "bounded" : "impossible", slots: [] };
}
