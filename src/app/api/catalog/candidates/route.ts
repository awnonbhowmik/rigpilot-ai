import {
  candidateHints,
  hintsFromParams,
  shortlistCandidates,
} from "@/features/catalog/model/candidate-selection";
import { curatedParts } from "@/features/catalog/model/curated";
import { bundledBenchmarks } from "@/features/performance/model/bundled";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const input = candidateHints.safeParse(hintsFromParams(query));
  const headers = { "Cache-Control": "private, no-store" };
  if (!input.success || query.size > 12)
    return Response.json(
      { error: "Review the candidate filters." },
      { status: 400, headers },
    );
  const benchmarks = new Set(
    (await bundledBenchmarks())
      .filter((record) => record.workload === input.data.workload)
      .map(({ componentId }) => componentId),
  );
  return Response.json(
    { items: shortlistCandidates(curatedParts, input.data, benchmarks, 16) },
    { headers },
  );
}
