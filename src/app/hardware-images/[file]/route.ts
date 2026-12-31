import { redirectLegacyImage } from "@/lib/hardware/visuals/legacy";

export function GET(
  _request: Request,
  { params }: { params: Promise<{ file: string }> },
) {
  return redirectLegacyImage(params, "hardware");
}
