import release from "../../../../package.json";

export function GET() {
  return Response.json(
    {
      status: "ok",
      mode: "demonstration",
      version: release.version,
      revision: process.env.RIGPILOT_BUILD_REVISION || null,
      builtAt: process.env.RIGPILOT_BUILD_TIMESTAMP || null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
