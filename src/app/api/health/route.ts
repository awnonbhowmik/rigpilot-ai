export function GET() {
  return Response.json(
    { status: "ok", mode: "demonstration" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
