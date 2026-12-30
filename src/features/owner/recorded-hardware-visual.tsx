import { AccessoryVisual, PartVisual } from "@/features/catalog/part-visual";
import { getAccessory } from "@/lib/hardware/accessories";
import type { hardwareName } from "./model/model";

export function RecordedHardwareVisual({
  hardware,
}: {
  hardware: Parameters<typeof hardwareName>[0];
}) {
  if (hardware.type === "component")
    return (
      <PartVisual
        kind={hardware.component.kind}
        part={hardware.component}
        compact
      />
    );
  return (
    <AccessoryVisual
      part={hardware.catalogId ? getAccessory(hardware.catalogId) : undefined}
      compact
    />
  );
}
