"""Render original studio illustrations using the bundled catalog's shape and finish data."""
import argparse
from hashlib import sha256
import json
from math import cos, pi, sin
from pathlib import Path
import re
import sys
import time

import bpy
from mathutils import Vector

BLACK = (.073, .084, .104)
DARK = (.118, .141, .174)
GRAY = (.23, .266, .32)
SILVER = (.58, .63, .70)
WHITE = (.83, .86, .89)
INK = (.025, .032, .044)
GOLD = (.60, .37, .11)
GREEN = (.045, .19, .13)
BLUE = (.075, .155, .37)
RED = (.40, .045, .060)
OAK = (.50, .29, .14)
RGB = ((.8, .21, .33), (.43, .18, .78), (.10, .42, .85), (.12, .66, .65))
TAU = 2 * pi


def mesh(name, vertices, faces, color):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.color = (*color, 1)
    return obj


def prism(points, position, thickness, color, *, front=False, bevel=0):
    count = len(points)
    x, y, z = position
    vertices = [
        (x + u, y - level, z + v) if front else (x + u, y + v, z + level)
        for level in (-thickness / 2, thickness / 2)
        for u, v in points
    ]
    faces = [
        tuple(reversed(range(count))),
        tuple(range(count, 2 * count)),
        *((i, (i + 1) % count, (i + 1) % count + count, i + count)
          for i in range(count)),
    ]
    obj = mesh("Part", vertices, faces, color)
    if bevel:
        modifier = obj.modifiers.new("Rounded edges", "BEVEL")
        modifier.width = bevel
        modifier.segments = 2
    return obj


def block(position, size, color, bevel=.018):
    x, y, z = size
    points = [(-x / 2, -y / 2), (x / 2, -y / 2), (x / 2, y / 2), (-x / 2, y / 2)]
    return prism(points, position, z, color, bevel=bevel)


def disk(position, radius, thickness, color, *, front=False, vertices=32):
    points = [(radius * cos(i * TAU / vertices), radius * sin(i * TAU / vertices))
              for i in range(vertices)]
    return prism(points, position, thickness, color, front=front)


def tube(points, radius, color):
    curve = bpy.data.curves.new("Cable", "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = radius
    curve.bevel_resolution = 3
    path = curve.splines.new("BEZIER")
    path.bezier_points.add(len(points) - 1)
    for handle, point in zip(path.bezier_points, points):
        handle.co = point
        handle.handle_left_type = handle.handle_right_type = "AUTO"
    obj = bpy.data.objects.new("Cable", curve)
    bpy.context.collection.objects.link(obj)
    obj.color = (*color, 1)


def writing(value, position, size, max_width, *, color=INK, front=False, align="CENTER"):
    value = str(value or "").strip()
    if not value:
        return
    text = bpy.data.curves.new("Model marking", "FONT")
    text.body = value
    text.align_x = align
    text.align_y = "CENTER"
    text.size = min(size, max_width / max(1, len(value)) * 1.56)
    obj = bpy.data.objects.new("Model marking", text)
    bpy.context.collection.objects.link(obj)
    obj.location = position
    if front:
        obj.rotation_euler.x = pi / 2
    obj.color = (*color, 1)


def finish(part, fallback=DARK):
    name = part["name"].lower()
    tones = {"white": WHITE, "silver": SILVER, "black": BLACK,
             "gray": GRAY, "grey": GRAY, "red": RED, "blue": BLUE}
    match = re.search(r"\b(" + "|".join(tones) + r")\b", name)
    return tones[match[0]] if match else fallback


def model(part):
    name = part["name"]
    brand = part.get("manufacturer", "")
    return re.sub(r"\s+(?:OEM/Tray|GDDR[567X]+)\b.*$", "",
                  name.removeprefix(brand + " "), flags=re.I)


def fan(position, radius, *, front=False, trim=GRAY, blades=DARK):
    x, y, z = position
    def depth(value):
        return (x, y - value, z) if front else (x, y, z + value)

    disk(depth(0), radius, .09, trim, front=front)
    disk(depth(.055), radius * .91, .035, INK, front=front)
    for index in range(7):
        a = index * TAU / 7
        points = [(r * radius * cos(a + angle), r * radius * sin(a + angle))
                  for r, angle in ((.18, -.10), (.50, -.38), (.83, -.30), (.86, .02),
                                   (.70, .24), (.43, .25), (.22, .17))]
        prism(points, depth(.085), .014, blades, front=front, bevel=.008)
    disk(depth(.108), radius * .24, .045, trim, front=front)
    disk(depth(.136), radius * .18, .018, blades, front=front)


def cpu(part):
    socket = part.get("socket", "")
    large = socket.startswith(("sTR", "SP", "TR"))
    width = 2.24 if large else 1.82
    depth = width * (1.18 if large or socket in {"LGA1700", "LGA1851"} else 1)
    block((0, 0, .15), (width, depth, .14), GREEN, .045)
    x, y = width / 2 - .12, depth / 2 - .12
    if socket == "AM5":
        # AM5 packages have pronounced notches at the four corners.
        points = [(-x+.23, -y), (x-.23, -y), (x-.23, -y+.15), (x, -y+.15),
                  (x, y-.15), (x-.23, y-.15), (x-.23, y), (-x+.23, y),
                  (-x+.23, y-.15), (-x, y-.15), (-x, -y+.15), (-x+.23, -y+.15)]
    else:
        points = [(-x+.10, -y), (x-.10, -y), (x, -y+.10), (x, y-.10),
                  (x-.10, y), (-x+.10, y), (-x, y-.10), (-x, -y+.10)]
    if socket.startswith("BGA"):
        block((0, 0, .29), (1.07, .88, .17), DARK, .04)
        writing(part.get("manufacturer", ""), (0, .11, .381), .20, .90, color=WHITE)
        writing(model(part), (0, -.14, .381), .12, .94, color=SILVER)
    else:
        prism(points, (0, 0, .29), .16, SILVER, bevel=.043)
        writing(part.get("manufacturer", ""), (0, .23, .375), .30, width * .67)
        writing(model(part), (0, -.05, .375), .19, width * .73)
        writing(socket, (0, -.34, .375), .115, width * .65, color=GRAY)
    for offset in (-.59, .59):
        for index in range(7):
            block((offset, y + .048, .226) if index == 0 else
                  (offset + (index - 3) * .062, -y - .048, .226),
                  (.032, .034, .010), GOLD, .003)


def gpu(part):
    name = part["name"].lower()
    length_mm = part.get("lengthMm") or 245
    explicit = re.search(r"\b(single|dual|triple)[ -]?fan\b", name)
    if explicit:
        count = {"single": 1, "dual": 2, "triple": 3}[explicit[1]]
    elif re.search(r"\b(?:dual|2x|twin)\b", name):
        count = 2
    elif re.search(r"\b(?:3x|trio)\b", name):
        count = 3
    else:
        count = 1 if length_mm < 175 else 2 if length_mm < 277 else 3
    width = min(3.60, max(1.58, length_mm / 90))
    color = finish(part)
    accent = SILVER if color == WHITE else GRAY
    thickness = min(.54, max(.20, (part.get("slotsWide") or 2) * .135))
    block((0, 0, .11), (width, .95, .14), BLACK)
    block((0, 0, .27), (width, .98, thickness), color, .07)
    block((0, .52, .31), (width * .86, .035, thickness * .64), INK)
    for index in range(25):
        block(((index - 12) * width * .033, .524, .31), (.021, .046, thickness * .61), SILVER, .002)
    block((-width / 2 - .046, 0, .24), (.065, 1.16, thickness + .19), SILVER)
    block((-.33 * width, -.55, .104), (width * .27, .16, .028), GOLD, .002)
    face = .27 + thickness / 2
    for index in range(count):
        x = (index - (count - 1) / 2) * width / count
        radius = min(.423, width / count * .43)
        fan((x, .014, face), radius, trim=accent, blades=DARK if color != WHITE else WHITE)
    writing(part.get("graphicsProcessor") or model(part), (0, -.433, face + .005),
            .105, width * .82, color=INK if color == WHITE else WHITE)


def motherboard(part):
    shape = part.get("formFactor", "")
    height = 1.57 if shape == "Mini-ITX" else 1.93 if shape == "mATX" else 2.35
    width = height if shape in {"Mini-ITX", "mATX"} else 1.88
    board = BLACK if "ultra durable" not in part["name"].lower() else DARK
    block((0, 0, .13), (width, height, .12), board, .024)
    for x in (-width / 2 + .12, width / 2 - .1):
        for y in (-height / 2 + .11, height / 2 - .08):
            disk((x, y, .194), .043, .017, GOLD, vertices=12)
            disk((x, y, .209), .021, .010, INK, vertices=12)
    x, y = -.14, height * .16
    block((x, y, .235), (.59, .58, .089), SILVER)
    block((x, y, .292), (.43, .42, .029), GRAY)
    writing(part.get("socket"), (x, y, .309), .11, .41, color=WHITE)
    slots = min(8, part.get("memorySlots") or (2 if shape == "Mini-ITX" else 4))
    for index in range(slots):
        block((width * .23 + index * .047, y, .239), (.031, height * .43, .10),
              GRAY if index % 2 else DARK, .005)
    for index in range(7):
        block((-width / 2 + .102, height * .35 - index * height * .085, .31),
              (.18, height * .068, .24), SILVER, .013)
    lanes = min(4, part.get("pcieSlots") or (1 if shape == "Mini-ITX" else 2))
    for index in range(lanes):
        block((-.16, -.24 - index * .18, .234), (width * .57, .063, .088),
              SILVER if not index else DARK, .008)
    for index in range(min(3, part.get("m2Slots") or 0)):
        block((.12, -.104 - index * .126, .233), (width * .34, .068, .060), GRAY)
    block((.427 * width, -.33 * height, .246), (.26, .31, .11), finish(part, GRAY))
    writing(part.get("chipset", ""), (.427 * width, -.33 * height, .303), .082, .23, color=WHITE)
    writing(model(part), (-.17, -.43 * height, .198), .091, width * .67, color=SILVER)


def memory(part):
    name = part["name"].lower()
    compact = bool(re.search(r"so[ -]?dimm", part.get("formFactor") or "", re.I))
    width = 1.33 if compact else 2.33
    height = max(.34, min(.74, (part.get("dimmHeightMm") or (30 if compact else 38)) / 76))
    count = min(part.get("moduleCount") or 1, 8)
    color = finish(part, DARK)
    bare = compact or bool(re.search(r"\b(?:value|server|registered|sodimm|ecc)\b", name))
    for index in range(count):
        y, z = index * (height * .47 + .09), .11 + index * .13
        block((0, y, z), (width, height, .065), GREEN, .028)
        for pin in range(20 if compact else 34):
            x = width * (.90 * pin / (19 if compact else 33) - .45)
            if abs(x - width * .08) > .027:
                block((x, y - height * .46, z + .037), (.028, .052, .013), GOLD, .003)
        if bare:
            for chip in range(4 if compact else 8):
                x = width * ((chip - 1.5) / 5 if compact else (chip - 3.5) / 9)
                block((x, y + .03, z + .062), (width * (.12 if compact else .08), height * .45, .052), BLACK)
            block((width * .21, y + .07, z + .095), (width * .37, .11, .014), WHITE)
        else:
            block((0, y + .045, z + .053), (width * .99, height - .071, .082), color, .042)
            if "rgb" in name:
                for segment, tone in enumerate(RGB):
                    block((width * (segment - 1.5) * .228, y + height * .47, z + .067),
                          (width * .23, .058, .064), tone, .017)
        text = f"{part.get('generation') or ''}   {part.get('capacityGiB') or ''} GB   {part.get('speedMtps') or ''}".rstrip()
        writing(text, (width * .08 if not bare else width * .21, y + .07, z + .106),
                .116, width * (.72 if not bare else .33), color=INK if bare or color == WHITE else WHITE)


def storage(part):
    form = part.get("formFactor") or ""
    name = part["name"].lower()
    stick = form.startswith("M.2") or form.lower() == "msata"
    drive = part.get("storageType") == "HDD"
    size = part.get("capacityGB") or 0
    capacity = f"{size / 1000:g} TB" if size >= 1000 else f"{size} GB"
    identity = (part.get("modelNumbers") or [model(part)])[0]
    if stick:
        length = re.search(r"(?:22|30)(30|42|60|80|10)", form)
        width = (int(length[1]) / 36 if length and length[1] != "10" else 2.20)
        depth = .78 if form.lower() == "msata" else .61
        block((0, 0, .19), (width, depth, .084), GREEN, .025)
        for i in range(12):
            block((width / 2 - .07, (i - 5.5) * depth / 14, .237), (.105, .020, .014), GOLD, .002)
        disk((-width / 2 + .06, 0, .236), .058, .016, SILVER)
        disk((-width / 2 + .06, 0, .248), .027, .016, INK)
        block((-.025, 0, .267), (width - .35, depth * .91, .053), DARK, .026)
        has_heatsink = "heatsink" in name or bool(re.search(r"\bHS\b", part["name"]))
        if has_heatsink:
            for i in range(7):
                block((-.025, (i - 3) * depth / 8, .329), (width - .38, .035, .084), GRAY, .004)
            block((-.07, 0, .379), (width * .66, depth * .47, .015), BLACK)
        z = .389 if has_heatsink else .298
        writing(part["manufacturer"], (-.08, .116, z), .13, width * .71, color=WHITE)
        writing(capacity, (-.08, -.02, z), .107, width * .71, color=WHITE)
        writing(identity, (-.08, -.15, z), .073, width * .71, color=SILVER)
        return
    width, depth = (2.20, 1.55) if form.startswith('3.5') else (1.96, 1.37)
    thickness = .31 if drive else .14
    base = SILVER if drive else finish(part, DARK)
    block((0, 0, .24), (width, depth, thickness), base, .058)
    top = .24 + thickness / 2
    if drive:
        for x in (-width * .40, width * .40):
            for y in (-depth * .40, depth * .40):
                disk((x, y, top + .013), .046, .021, GRAY, vertices=12)
        block((-.09, .03, top + .02), (width * .75, depth * .72, .032), WHITE, .035)
    writing(part["manufacturer"], (0, .22, top + .038), .23, width * .70,
            color=INK if drive else WHITE)
    writing(capacity, (0, -.10, top + .038), .27, width * .68, color=INK if drive else WHITE)
    writing(identity, (0, -.34, top + .038), .082, width * .74, color=GRAY if drive else SILVER)


def psu(part):
    form = part.get("formFactor") or ""
    compact = form.startswith("SFX")
    width = 1.59 if compact else 1.96
    depth = min(2.58, max(1.20, (part.get("lengthMm") or (110 if compact else 155)) / 82))
    height = .69 if compact else .88
    color = finish(part, BLACK)
    block((0, 0, height / 2), (width, depth, height), color, .064)
    radius = min(width, depth) * .405
    fan((0, .02, height), radius, trim=GRAY, blades=DARK)
    for i in range(-5, 6):
        x = radius * i / 6
        reach = (radius * radius - x * x) ** .5
        block((x, .02, height + .158), (.022, reach * 2, .019), color, .003)
    block((0, -depth / 2 - .012, height / 2), (width * .69, .03, height * .67), DARK, .028)
    writing(f"{part.get('capacityWatts') or ''} W", (-width * .10, -depth / 2 - .029, height * .57),
            .30, width * .52, front=True, color=WHITE)
    writing(form, (-width * .10, -depth / 2 - .03, height * .28),
            .13, width * .52, front=True, color=SILVER)


def case(part):
    name = part["name"].lower()
    form = (part.get("formFactor") or "").lower()
    small = "itx" in form or "micro" in form
    dims = part.get("dimensions") or {}
    width = (dims.get("widthMm") or (180 if small else 220)) / 140
    depth = (dims.get("lengthMm") or (350 if small else 440)) / 140
    height = (dims.get("heightMm") or (315 if small else 440)) / 140
    color = finish(part)
    wall = .069
    base = .12
    # Paneled structure with a visible chassis and a separate front fascia.
    block((0, 0, base), (width, depth, .12), color, .043)
    block((0, 0, base + height), (width, depth, .11), color, .043)
    block((-width / 2 + wall / 2, 0, base + height / 2), (wall, depth, height), color)
    block((0, depth / 2 - wall / 2, base + height / 2), (width, wall, height), color)
    face_y = -depth / 2
    block((0, face_y, base + height / 2), (width * .94, .10, height * .96), BLACK, .05)
    if re.search(r"\b(?:north|wood)\b", name):
        for index in range(10):
            x = (index - 4.5) * width * .089
            block((x, face_y - .052, base + height / 2),
                  (width * .060, .072, height * .88), OAK, .018)
    elif any(word in name for word in ("airflow", "mesh", "vent", "meshify")):
        for index in range(25):
            z = base + (index + 1) * height / 26
            block((0, face_y - .053, z), (width * .83, .040, height / 104), DARK, .006)
        for index in range(8):
            x = (index - 3.5) * width / 9
            block((x, face_y - .053, base + height / 2),
                  (.018, .041, height * .93), DARK, .004)
    else:
        block((0, face_y - .034, base + height / 2),
              (width * .86, .083, height * .92), color, .055)
        for index in range(16):
            block((width * .41, face_y - .080, base + height * (.13 + index * .048)),
                  (width * .028, .013, height * .017), DARK, .003)
    pane_x = width / 2 - wall / 2
    if re.search(r"window|glass|\bTG\b|clear", name, re.I):
        pane = (.14, .18, .23) if color != WHITE else (.39, .43, .49)
        block((pane_x, 0, base + height * .545), (wall, depth * .93, height * .84), pane, .039)
        block((pane_x + .008, 0, base + height * .115), (wall, depth, height * .22), color)
    else:
        block((pane_x, 0, base + height / 2), (wall, depth, height), color, .045)
    for x in (-width * .36, width * .36):
        for y in (-depth * .36, depth * .36):
            disk((x, y, .05), min(width, depth) * .075, .10, BLACK, vertices=20)
    block((0, face_y + depth * .13, base + height + .060), (width * .78, depth * .13, .020),
          DARK, .025)
    for index in range(3):
        block(((index - .5) * width * .097, face_y + depth * .13, base + height + .076),
              (width * .07, .036, .012), INK, .004)
    disk((-width * .29, face_y + depth * .13, base + height + .077),
         width * .043, .017, SILVER)
    writing(part["manufacturer"], (0, face_y - .082, base + height * .092), .10,
            width * .71, front=True, color=INK if color == WHITE else SILVER)


def cooling(part):
    size = (part.get("fanSizeMm") or 120) / 93
    count = max(1, min(3, part.get("fanCount") or 1))
    name = part["name"].lower()
    color = finish(part)
    trim = (.28, .105, .064) if part["manufacturer"] == "Noctua" and color != BLACK else GRAY
    if part.get("liquidCooled"):
        radiator = (size * count, size * 1.02, .25)
        block((0, .45, .49), radiator, BLACK, .065)
        for i in range(count):
            fan(((i - (count - 1) / 2) * size, .45, .62), size * .47, trim=trim,
                blades=WHITE if color == WHITE else DARK)
        block((-.33, -1.05, .26), (.76, .63, .48), color, .10)
        writing(part["manufacturer"], (-.33, -1.05, .505), .12, .65,
                color=INK if color == WHITE else WHITE)
        for i in (-.12, .12):
            tube([(-.01, -1.05+i, .34), (max(.78, radiator[0]*.47), -1.02+i, .40),
                  (radiator[0]*.56, -.32+i, .46), (radiator[0]*.48, .34+i, .49)], .043, DARK)
        return
    height = max(.45, min(2.20, (part.get("heightMm") or 115) / 89))
    fanless = "fanless" in name
    block((0, 0, .14), (size * .59, size * .53, .18), SILVER)
    if height < .92:
        disk((0, 0, height / 2), size * .48, height * .73, SILVER)
        for i in range(20):
            a = i * TAU / 20
            disk((cos(a) * size * .43, sin(a) * size * .43, height * .45),
                 size * .058, height * .64, GRAY, vertices=8)
        if not fanless:
            fan((0, 0, height * .83), size * .46, trim=trim, blades=DARK)
        return
    towers = 2 if count >= 2 or re.search(r"nh-d15|peerless|phantom spirit|dark rock pro", name) else 1
    fin_color = BLACK if color == BLACK and ("black" in name or "chromax" in name) else SILVER
    for tower in range(towers):
        y = (tower - (towers - 1) / 2) * size * .60
        for index in range(16):
            block((0, y, .36 + index * (height - .38) / 16),
                  (size * .99, size * .53, .035), fin_color, .012)
        for x in (-.25 * size, .25 * size):
            tube([(x*.42, 0, .22), (x, y*.70, .30), (x, y, .46), (x, y, height+.021)],
                 .042, fin_color)
    if not fanless:
        for i in range(min(count, towers)):
            y = -(towers - i) * size * .31
            fan((0, y, height * .61), size * .48, front=True,
                trim=BLACK if "chromax" in name else trim,
                blades=OAK if part["manufacturer"] == "Noctua" and "chromax" not in name else DARK)


def screen(part, pen=False):
    height, width = (1.37, 2.14) if pen else (1.54, 2.73)
    base = .17 if pen else .56
    z = base + height / 2
    block((0, 0, z), (width, .10, height), DARK, .065)
    block((0, -.053, z + .039), (width - .117, .018, height - .192),
          (.084, .118, .163), .046)
    writing(part["manufacturer"], (0, -.066, base + .049), .079, .68, color=SILVER, front=True)
    if pen:
        tube([(1.27, -.39, .15), (1.45, -.42, .41), (1.70, -.47, .91)], .033, DARK)
    else:
        block((0, .091, .46), (.17, .20, .81), SILVER, .048)
        block((0, .071, .11), (1.16, .70, .13), SILVER, .067)


def accessory(part):
    kind = part["kind"]
    if kind == "monitor":
        return screen(part)
    if kind == "pen-display":
        return screen(part, True)
    if kind == "fan":
        classic = "redux" not in part["name"]
        frame, blades = ((.54, .37, .24), (.285, .090, .055)) if classic else (GRAY, DARK)
        block((0, 0, .16), (1.72, 1.72, .20), frame, .08)
        fan((0, 0, .267), .78, trim=frame, blades=blades)
        for x in (-.73, .73):
            for y in (-.73, .73):
                disk((x, y, .265), .082, .023, INK, vertices=16)
        return
    if kind == "cable":
        name = part["name"]
        points = [(1.15, -.32, .15), (.57, -.52, .16), (-.46, -.59, .16),
                  (-1.22, -.09, .16), (-.82, .49, .16), (.43, .61, .16),
                  (1.22, .37, .16), (1.43, .15, .16)]
        tube(points, .048, BLACK)
        for index, (x, y, _) in enumerate((points[0], points[-1])):
            z = .16
            compact = index == 0 and "USB-C" in name
            block((x+.12, y, z), (.25, .16 if compact else .27, .13), DARK, .036)
            block((x+.29, y, z), (.17, .092 if compact else .225, .089), SILVER, .012)
        writing("HDMI" if "HDMI" in name else "DP", (1.27, -.32, .229), .082, .16, color=WHITE)
        return
    if kind == "usb-card":
        block((0, 0, .17), (1.68, 1.03, .13), GREEN)
        block((-.87, 0, .27), (.056, 1.19, .34), SILVER)
        block((-.39, -.54, .17), (.50, .18, .040), GOLD)
        for i in range(4):
            block((-.65, (i-1.5) * .22, .28), (.39, .18, .16), SILVER)
            block((-.853, (i-1.5) * .22, .28), (.027, .108, .072), BLUE)
        block((.09, 0, .278), (.33, .31, .083), DARK)
        return
    if kind == "usb-hub":
        block((0, 0, .19), (1.96, .66, .34), DARK, .063)
        for i in range(4):
            x = (i-1.5) * .39
            block((x, -.337, .23), (.27, .023, .113), SILVER, .008)
            block((x, -.354, .23), (.23, .018, .080), BLUE, .005)
        writing(part["manufacturer"], (0, 0, .367), .19, 1.40, color=SILVER)
        return
    block((0, 0, .21), (1.30, .76, .34), DARK, .07)
    tube([(-.58, 0, .21), (-1.03, -.18, .19), (-1.15, -.53, .22)], .051, DARK)
    block((-1.16, -.63, .22), (.27, .31, .16), BLACK, .043)
    writing(part["manufacturer"], (0, .04, .387), .23, 1.03, color=SILVER)


builders = {
    "cpu": cpu, "gpu": gpu, "motherboard": motherboard, "memory": memory,
    "storage": storage, "psu": psu, "case": case, "cooling": cooling,
    **dict.fromkeys(("fan", "monitor", "pen-display", "adapter", "usb-card", "cable", "usb-hub"), accessory),
}


def camera(scene, part, framing):
    angle, elevation = framing
    if part["kind"] in {"cpu", "motherboard", "storage", "memory", "fan"}:
        direction = Vector((angle*.60, -1, 1.59 + elevation))
    elif part["kind"] in {"case", "monitor", "pen-display"}:
        direction = Vector((.72 + angle*.23, -1, .45 + elevation))
    else:
        direction = Vector((.49 + angle*.39, -1, .80 + elevation))
    direction.normalize()
    rotation = direction.to_track_quat("Z", "Y")
    right = rotation @ Vector((1, 0, 0))
    up = rotation @ Vector((0, 1, 0))
    bpy.context.view_layer.update()
    coords = [obj.matrix_world @ Vector(corner)
              for obj in bpy.context.scene.objects if obj.type in {"MESH", "CURVE", "FONT"}
              for corner in obj.bound_box]
    across = [point.dot(right) for point in coords]
    tall = [point.dot(up) for point in coords]
    center = right * ((min(across) + max(across)) / 2) + up * ((min(tall) + max(tall)) / 2)
    cam = scene.camera
    cam.location = center + direction * 12
    cam.rotation_euler = rotation.to_euler()
    cam.data.ortho_scale = max(max(across) - min(across), (max(tall) - min(tall)) * 1.5) * 1.15
    return min(point.z for point in coords)


def render(scene, part, path):
    for obj in list(scene.objects):
        if obj != scene.camera:
            bpy.data.objects.remove(obj, do_unlink=True)
    for data in (bpy.data.meshes, bpy.data.curves):
        for item in list(data):
            if item.users == 0:
                data.remove(item)
    builders[part["kind"]](part)
    digest = sha256(part["id"].encode()).digest()
    angle = ((int.from_bytes(digest[:2]) / 65535) - .5) * .68 + .43
    elevation = ((int.from_bytes(digest[2:4]) / 65535) - .5) * .36
    floor_level = camera(scene, part, (angle, elevation))
    block((0, 0, floor_level - .025), (200, 200, .04), (.70, .73, .77), 0)
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("catalog", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--part", action="append", default=[])
    parser.add_argument("--shard", type=int, default=0)
    parser.add_argument("--shards", type=int, default=1)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    if not 0 <= args.shard < args.shards:
        parser.error("expected 0 <= shard < shards")
    parts = json.loads(args.catalog.read_text())
    parts = [p for p in parts if not args.part or any(p["id"].startswith(k) for k in args.part)]
    args.output.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    bpy.ops.object.camera_add()
    scene = bpy.context.scene
    scene.camera = bpy.context.object
    scene.camera.data.type = "ORTHO"
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.render_aa = "8"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.studio_light = "paint.sl"
    scene.display.shading.color_type = "OBJECT"
    scene.display.shading.show_shadows = True
    scene.display.shading.show_cavity = True
    scene.display.shading.cavity_type = "BOTH"
    scene.display.shading.cavity_ridge_factor = .70
    scene.display.shading.cavity_valley_factor = .85
    scene.display.light_direction = (-.5, -.6, .7)
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x = 540
    scene.render.resolution_y = 360
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    started = time.perf_counter()
    for part in parts[args.shard::args.shards]:
        path = args.output / f"{part['id']}.png"
        if not path.exists():
            render(scene, part, path)
    print(f"Shard {args.shard} complete in {time.perf_counter() - started:.1f} seconds")


if __name__ == "__main__":
    run()
