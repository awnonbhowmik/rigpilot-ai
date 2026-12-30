import { mkdir, writeFile } from "node:fs/promises";

// Original diagrams. Each figure is an example of a form, with no brand marks.
const colors = {
  edge: "#6191a5",
  body: "#243d4c",
  dark: "#142a37",
  metal: "#aac3ce",
  teal: "#4abcf1",
  green: "#77b99f",
  gold: "#e3b75f",
};
const block = (x, y, width, height, fill = colors.body, radius = 3) =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${fill}"/>`;
const ring = (x, y, r, fill = colors.dark) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const line = (d, stroke = colors.edge) =>
  `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round"/>`;
const pins = (x, y, count, step, height) =>
  Array.from({ length: count }, (_, i) =>
    block(x + i * step, y, 2, height, colors.gold, 0),
  ).join("");
const fan = (x, y, r) =>
  `<g transform="translate(${x} ${y}) scale(${r / 20})">${ring(0, 0, 22, colors.metal)}${ring(0, 0, 20)}
    ${Array.from({ length: 7 }, (_, i) => `<path d="M-2-5Q-17-9-11-15Q-1-20 4-13Q4-8 2-5Z" fill="#6f99a9" transform="rotate(${i * (360 / 7)})"/>`).join("")}
    ${ring(0, 0, 5, colors.metal)}</g>`;

function board(x, w, slots) {
  return (
    block(x + 4, 18, w, 98, colors.dark) +
    block(x, 13, w, 98, "#306157") +
    block(x + 12, 23, 27, 12, colors.metal) +
    block(x + 30, 39, 34, 33, colors.dark) +
    block(x + 36, 45, 22, 21, colors.metal) +
    Array.from({ length: slots }, (_, i) =>
      block(
        x + w - 18 - i * 6,
        28,
        4,
        48,
        i % 2 ? colors.teal : colors.dark,
        1,
      ),
    ).join("") +
    block(x + 15, 83, w - 44, 6, colors.teal) +
    block(x + 15, 95, w - 50, 5, colors.dark) +
    line(`M${x + 10} 78h14l10-7m${w - 64} 8h17m-60-42v26`, colors.green)
  );
}
function gpu(fans) {
  const left = 36;
  return (
    block(29, 27, 8, 79, colors.metal) +
    block(left, 36, 171, 63, colors.dark) +
    block(left + 3, 32, 168, 58, colors.body) +
    block(left + 15, 89, 68, 5, colors.gold, 1) +
    block(48, 38, 145, 4, colors.teal, 1) +
    (fans > 0
      ? Array.from({ length: fans }, (_, i) =>
          fan(left + ((i + 0.5) * 168) / fans, 65, 21),
        ).join("")
      : line("M58 57h134m-134 8h134m-134 8h134m-134 8h134", colors.metal))
  );
}
function memory(short, kit) {
  const w = short ? 113 : 172,
    x = (240 - w) / 2;
  const module = (y) =>
    block(x, y, w, 26, "#346e62") +
    pins(x + 8, y + 21, short ? 24 : 39, 4, 7) +
    Array.from({ length: short ? 4 : 7 }, (_, i) =>
      block(x + 9 + i * 23, y + 5, 17, 13, colors.dark, 2),
    ).join("");
  return kit ? module(49) + module(70) : module(55);
}
function drive(solid) {
  return (
    block(53, 22, 138, 91, colors.dark, 8) +
    block(48, 17, 138, 91, colors.metal, 8) +
    block(54, 23, 126, 79, colors.body, 4) +
    (solid
      ? block(68, 38, 98, 45, colors.dark) +
        line("M80 52h50m-50 9h62m-62 9h37", colors.teal)
      : ring(109, 61, 33, colors.metal) +
        ring(109, 61, 26, colors.edge) +
        ring(109, 61, 8, colors.metal) +
        line("M162 83 131 67", colors.teal)) +
    block(82, 104, 56, 7, colors.dark) +
    pins(89, 104, 10, 4, 4)
  );
}
function stick(short) {
  const x = short ? 68 : 36,
    w = 240 - 2 * x;
  return (
    block(x, 47, w, 38, "#367669") +
    block(x + 12, 52, 27, 25, colors.dark) +
    block(x + 45, 52, 29, 25, colors.dark) +
    (!short ? block(x + 83, 52, 48, 25, colors.dark) : "") +
    pins(x + w - 12, 47, 1, 2, 38) +
    ring(x + 5, 66, 3, colors.metal) +
    line(`M${x + 19} 79h${w - 40}`, colors.green)
  );
}
function supply(small) {
  const w = small ? 112 : 156,
    x = (240 - w) / 2;
  return (
    block(x + 6, 37, w, 66, colors.dark, 6) +
    block(x, 30, w, 66, colors.body, 6) +
    fan(x + 40, 63, 24) +
    block(x + w - 34, 49, 24, 19, colors.dark) +
    block(x + w - 26, 74, 14, 7, colors.teal) +
    line(`M${x + 72} 79h18`)
  );
}
function chassis(small) {
  const h = small ? 77 : 100,
    y = (132 - h) / 2;
  return (
    block(71, y + 5, 108, h, colors.dark, 7) +
    block(64, y, 107, h, colors.body, 7) +
    block(72, y + 8, 59, h - 16, colors.dark) +
    block(137, y + 8, 26, h - 16) +
    fan(150, y + 28, 10) +
    fan(150, y + 53, 10) +
    line(`M82 ${y + 19}h35m-35 7h24`, colors.teal) +
    block(74, y + h, 13, 4, colors.metal) +
    block(151, y + h, 12, 4, colors.metal)
  );
}
function panel(pen) {
  return (
    block(41, 15, 157, 90, colors.dark, 6) +
    block(47, 21, 145, 76, "#30576c", 3) +
    line("M54 88l30-29 27 15 34-36 39 41", colors.teal) +
    (pen
      ? line("M164 110l35-29", colors.metal) + ring(163, 111, 2, colors.teal)
      : block(113, 104, 15, 12, colors.body) +
        block(88, 116, 65, 5, colors.metal))
  );
}
function cable(ends) {
  return (
    `<path d="M58 74C78 69 70 42 109 42c82 0 36 82-4 53-30-23 28-54 57-29" fill="none" stroke="#79a5b7" stroke-width="5"/>` +
    block(36, 63, 24, 20, colors.body) +
    block(28, 67, 10, 11, colors.metal) +
    block(160, 56, ends === "adapter" ? 46 : 25, 22, colors.body) +
    block(
      ends === "adapter" ? 203 : 182,
      61,
      ends === "usb-c" ? 8 : 14,
      11,
      colors.metal,
    ) +
    line("M41 69h12m118-6h9", colors.teal)
  );
}
const figures = {
  cpu:
    block(72, 21, 101, 94, colors.dark, 9) +
    block(67, 16, 100, 94, "#377465", 9) +
    block(79, 28, 77, 68, colors.metal, 7) +
    block(86, 36, 63, 52, "#87a7b6", 6) +
    pins(85, 102, 16, 4, 3) +
    line("M92 50h26m-26 9h42", "#e0edf2"),
  gpu: gpu(0),
  "gpu-single": gpu(1),
  "gpu-dual": gpu(2),
  "gpu-triple": gpu(3),
  motherboard: board(57, 126, 4),
  "board-matx": board(64, 112, 4),
  "board-itx": board(71, 98, 2),
  memory: memory(false, false),
  "memory-kit": memory(false, true),
  sodimm: memory(true, false),
  "sodimm-kit": memory(true, true),
  hdd: drive(false),
  "ssd-sata": drive(true),
  "ssd-m2": stick(false),
  "ssd-msata": stick(true),
  storage: drive(true),
  psu: supply(false),
  "psu-sfx": supply(true),
  case: chassis(false),
  "case-itx": chassis(true),
  cooling:
    block(118, 26, 55, 74, colors.metal, 6) +
    line("M125 36h42m-42 11h42m-42 11h42m-42 11h42m-42 11h42", colors.edge) +
    block(64, 28, 74, 67, colors.body, 6) +
    fan(101, 62, 28) +
    block(89, 96, 64, 8, colors.metal),
  "cooling-liquid":
    block(42, 27, 126, 48, colors.body, 6) +
    fan(76, 51, 18) +
    fan(132, 51, 18) +
    `<path d="M165 45C205 38 213 90 168 94M165 62C188 62 192 91 169 104" fill="none" stroke="#76a6ba" stroke-width="5"/>` +
    block(120, 81, 56, 30, colors.dark, 8) +
    ring(149, 96, 9, colors.teal),
  fan:
    block(75, 21, 90, 90, colors.body, 12) +
    fan(120, 66, 39) +
    [82, 158]
      .flatMap((x) => [28, 104].map((y) => ring(x, y, 3, colors.metal)))
      .join(""),
  monitor: panel(false),
  "pen-display": panel(true),
  accessory: cable("adapter"),
  adapter: cable("adapter"),
  cable: cable("video"),
  "cable-usbc": cable("usb-c"),
  "usb-hub":
    block(42, 44, 151, 48, colors.body, 9) +
    line("M46 63c-10 0-22-23-28-18") +
    Array.from({ length: 5 }, (_, i) =>
      block(54 + i * 26, 56, 19, 13, colors.dark),
    ).join("") +
    line("M58 62h10m17 0h10m16 0h10m16 0h10m16 0h10", colors.teal),
  "usb-card":
    block(39, 29, 9, 77, colors.metal) +
    block(47, 34, 151, 58, "#346e62") +
    block(89, 48, 37, 27, colors.dark) +
    pins(97, 86, 18, 4, 9) +
    block(50, 43, 25, 12, colors.metal) +
    block(50, 63, 25, 12, colors.metal) +
    block(139, 48, 30, 21, colors.dark),
};
const directory = new URL(
  "../../public/hardware-images/figures/",
  import.meta.url,
);
await mkdir(directory, { recursive: true });
await Promise.all(
  Object.entries(figures).map(([name, art]) =>
    writeFile(
      new URL(name + ".svg", directory),
      `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="132" viewBox="0 0 240 132"><ellipse cx="120" cy="116" rx="83" ry="6" fill="#102030" opacity=".24"/>${art}</svg>\n`,
    ),
  ),
);
