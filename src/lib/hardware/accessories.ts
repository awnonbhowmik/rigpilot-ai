import { z } from "zod";
import raw from "../../../data/hardware/accessories-v1.json";

const accessoryId = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(80);
const common = z.strictObject({
  id: accessoryId,
  name: z.string().min(1).max(120),
  manufacturer: z.string().min(1).max(120),
  model: z.string().min(1).max(120),
  description: z.string().min(1).max(240),
  url: z.url({ protocol: /^https$/ }).refine((value) => {
    const url = new URL(value);
    return !url.username && !url.password;
  }),
});
export const accessoryCatalog = z
  .array(
    z.discriminatedUnion("kind", [
      common.extend({
        kind: z.literal("fan"),
        sizeMm: z.int().positive().max(300),
        depthMm: z.int().positive().max(100),
      }),
      common.extend({
        kind: z.enum([
          "monitor",
          "pen-display",
          "adapter",
          "usb-card",
          "cable",
          "usb-hub",
        ]),
      }),
    ]),
  )
  .max(40)
  .refine((rows) => new Set(rows.map(({ id }) => id)).size === rows.length)
  .parse(raw);
export type Accessory = (typeof accessoryCatalog)[number];
const byId = new Map(accessoryCatalog.map((part) => [part.id, part]));
export const getAccessory = (id: string) => byId.get(id);
export const accessoryLabels = {
  fan: "Case Fans",
  monitor: "Monitors",
  "pen-display": "Pen Displays",
  adapter: "Display Adapters",
  "usb-card": "USB Expansion",
  cable: "Video Cables",
  "usb-hub": "USB Hubs",
};
export const maxAccessoryQuantity = 16;
export const accessorySelection = z
  .strictObject({
    id: accessoryId,
    quantity: z.int().min(1).max(maxAccessoryQuantity),
    owned: z.int().min(0).max(maxAccessoryQuantity).default(0),
  })
  .refine(
    ({ id, quantity, owned }) => !!getAccessory(id) && owned <= quantity,
    "Choose a catalog accessory and enter an owned count within the selected quantity.",
  );
export const accessoryPlan = z
  .array(accessorySelection)
  .max(8)
  .refine((rows) => new Set(rows.map(({ id }) => id)).size === rows.length);
export type AccessorySelection = z.output<typeof accessorySelection>;
type Plan = {
  accessories?: readonly AccessorySelection[];
  adapters?: readonly { id: string; quantity: number }[];
  peripherals?: readonly {
    deviceId: string;
    quantity: number;
    importance: string;
  }[];
};
export function plannedAccessories(options: Plan) {
  if (
    !options.accessories?.length &&
    !options.adapters?.length &&
    !options.peripherals?.length
  )
    return [];
  const selected = new Map(
    (options.accessories ?? []).map((item) => [item.id, item]),
  );
  const included = [
    ...(options.adapters ?? []),
    ...(options.peripherals ?? [])
      .filter(({ importance }) => importance === "required")
      .map(({ deviceId, quantity }) => ({ id: deviceId, quantity })),
  ];
  for (const { id, quantity } of included) {
    if (!getAccessory(id)) continue;
    const current = selected.get(id);
    if (!current || quantity > current.quantity)
      selected.set(id, { id, quantity, owned: current?.owned ?? 0 });
  }
  return [...selected.values()].flatMap((entry) => {
    const part = getAccessory(entry.id);
    return part ? [{ ...entry, part }] : [];
  });
}
