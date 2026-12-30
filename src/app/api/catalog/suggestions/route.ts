import { curatedCatalog } from "@/features/catalog/model/curated";
import { catalogSearchSchema } from "@/schemas/catalog";

const headers = {
  "Cache-Control": "public, max-age=60, s-maxage=300",
  "X-Content-Type-Options": "nosniff",
};

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const query = catalogSearchSchema.safeParse({
    name: params.get("name") ?? "",
    kind: params.get("kind") ?? undefined,
    pageSize: 6,
    sort: "relevance",
  });
  if (!query.success || query.data.name.trim().length < 3)
    return Response.json({ names: [] }, { headers });
  const { items } = await curatedCatalog.browse(query.data);
  return Response.json(
    { names: [...new Set(items.map(({ name }) => name))] },
    { headers },
  );
}
