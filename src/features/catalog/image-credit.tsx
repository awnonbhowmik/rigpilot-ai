import type { exactVisualCredit } from "@/lib/hardware/visuals/exact";

export function ImageCredit({
  attribution,
}: {
  attribution: ReturnType<typeof exactVisualCredit>;
}) {
  return (
    <>
      {attribution.credit} ·{" "}
      <a href={attribution.licenseUrl}>{attribution.license}</a>
      {" · "}
      <a href={attribution.source}>{attribution.sourceTitle}</a>
      {" · "}
      {attribution.adaptation}
    </>
  );
}
