import type { workloadSchema } from "@/schemas/domain";
import type { z } from "zod";
import {
  fields,
  requestText,
  type Field,
  type Issue,
  type RequirementRow,
  type RequirementValue,
  issueMessages,
} from "./requirements";

export type Interpretation = { rows: RequirementRow[]; issues: Issue[] };
const inputMoney = String.raw`(?:(?:US\s*)?\$\s*|\bUSD\s+)(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?(?!\d|[.,]\d)`;
const countWord = String.raw`(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)`;
const counts = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
];
const count = (raw: string) =>
  /^\d+$/.test(raw) ? Number(raw) : counts.indexOf(raw.toLowerCase());
const money = (dollars: string, cents = "") =>
  Number(dollars.replaceAll(",", "")) * 100 + Number(cents.padEnd(2, "0"));
const clauseEnd =
  /[;!?\n]|,(?!\d)|\.(?!\d)|\band\b|\bbut\b|\bwhile\b|\bplus\b/gi;

function preceding(text: string, index: number) {
  return (
    text
      .slice(Math.max(0, index - 85), index)
      .split(clauseEnd)
      .at(-1)
      ?.trim() ?? ""
  );
}
const negative = (prefix: string) =>
  /\b(?:no|without|exclude|avoid|never|do not|don['’]t|does not|doesn['’]t|not)\b(?:\W+[\w’'-]+){0,4}\W*$/i.test(
    prefix,
  );
function importance(
  prefix: string,
  fallback: RequirementRow["importance"] = "required",
) {
  if (/\b(?:optional|if available|nice to have)\b/i.test(prefix))
    return "optional";
  if (
    /\b(?:require(?:d|s)?|must|only|at least|minimum|at most|maximum|need)\b/i.test(
      prefix,
    )
  )
    return "required";
  if (
    /\b(?:prefer(?:ably|red)?|ideally|if possible|would like|want)\b/i.test(
      prefix,
    )
  )
    return "preferred";
  return fallback;
}
function units(value: string, unit: string, memory: boolean) {
  const number = Number(value);
  if (memory) return Math.round(number * (/t/i.test(unit) ? 1024 : 1));
  const normalized = unit.toLowerCase();
  return Math.round(
    number *
      (normalized === "tb"
        ? 1000
        : normalized === "tib"
          ? 1099.511627776
          : normalized === "gib"
            ? 1.073741824
            : 1),
  );
}

const aliases = {
  amazon: /\bAmazon\b/i,
  newegg: /\bNewegg\b/i,
  "best-buy": /\bBest Buy\b/i,
  walmart: /\bWalmart\b/i,
  "bh-photo": /\bB\s*&\s*H(?: Photo(?: Video)?)?\b/i,
  adorama: /\bAdorama\b/i,
  "micro-center": /\bMicro[ -]Center\b/i,
} as const;
const workloads: [z.infer<typeof workloadSchema>, RegExp][] = [
  [
    "development",
    /\b(?:software development|develop(?:ment|er)|programming|coding|compile|compilation|Java|Python|TypeScript)\b/i,
  ],
  [
    "machine-learning",
    /\b(?:machine learning|ML training|train(?:ing)? (?:AI|models)|CUDA)\b/i,
  ],
  ["gaming", /\b(?:gaming|games|gameplay|esports)\b/i],
  [
    "analytics",
    /\b(?:data analytics|data analysis|data science|large datasets)\b/i,
  ],
  [
    "virtualization",
    /\b(?:virtuali[sz]ation|virtual machines?|homelab|hypervisor)\b/i,
  ],
  ["rendering", /\b(?:blender|3d rendering|cycles rendering)\b/i],
  [
    "video-editing",
    /\b(?:video editing|edit(?:ing)? videos?|DaVinci Resolve|Premiere Pro)\b/i,
  ],
  [
    "streaming",
    /\b(?:livestream(?:ing)?|live stream(?:ing)?|streaming (?:to )?Twitch|OBS)\b/i,
  ],
  ["nas", /\b(?:NAS|network.attached storage|file server)\b/i],
  [
    "scientific",
    /\b(?:scientific computing|simulations?|numerical computing)\b/i,
  ],
  ["office", /\b(?:office|spreadsheets|word processing)\b/i],
  [
    "productivity",
    /\b(?:productivity|web browsing|multitasking|family computer)\b/i,
  ],
  ["linux", /\b(?:Linux|Ubuntu|Debian|Fedora) workstation\b/i],
  ["general", /\b(?:general.purpose|everyday PC)\b/i],
];

export function parseRequirements(raw: string): Interpretation {
  const text = requestText.parse(raw);
  const rows: RequirementRow[] = [];
  const issues: Issue[] = [];
  const issue = (code: Exclude<Issue["code"], "conflict">) => {
    if (!issues.some((item) => item.code === code))
      issues.push({ code, message: issueMessages[code] });
  };
  function add(
    field: Field,
    value: RequirementValue,
    phrase: string,
    priority: RequirementRow["importance"] = "required",
    origin: RequirementRow["origin"] = "explicit",
  ) {
    if (!fields[field].schema.safeParse(value).success) {
      issue("quantity");
      return;
    }
    rows.push({
      field,
      value,
      phrase: phrase.trim().slice(0, 240),
      importance: priority,
      origin,
    });
  }
  const range = new RegExp(
    String.raw`\bbetween\s+${inputMoney}\s+(?:and|to)\s+${inputMoney}|(?:\bbudget\s*(?:is|of|:)?\s*)?${inputMoney}\s*(?:-|–|—|to)\s*${inputMoney}`,
    "gi",
  );
  const matchedRanges: [number, number][] = [];
  for (const match of text.matchAll(range)) {
    matchedRanges.push([match.index, match.index + match[0].length]);
    if (
      /^\s*(?:CAD|AUD|NZD|SGD|HKD|MXN|EUR|GBP)\b/i.test(
        text.slice(match.index + match[0].length),
      )
    ) {
      issue("currency");
      continue;
    }
    const offset = match[1] !== undefined ? 1 : 5;
    const minimum = money(match[offset], match[offset + 1]);
    const maximum = money(match[offset + 2], match[offset + 3]);
    if (minimum >= maximum) {
      issues.push({
        code: "conflict",
        field: "budget",
        message: "The budget range has an invalid lower and upper bound.",
      });
    } else {
      add("budgetFloor", minimum, match[0]);
      add("budget", maximum, match[0]);
      add("exclusive", false, match[0], "required", "derived");
    }
  }
  const dollar = new RegExp(inputMoney, "gi");
  for (const match of text.matchAll(dollar)) {
    if (
      matchedRanges.some(
        ([start, end]) => match.index >= start && match.index < end,
      )
    )
      continue;
    const before = preceding(text, match.index);
    const after = text.slice(
      match.index + match[0].length,
      match.index + match[0].length + 40,
    );
    const value = money(match[1], match[2]);
    if (
      /\b(?:CAD|AUD|NZD|SGD|HKD|MXN|EUR|GBP)\s*$/i.test(before) ||
      /^\s*(?:CAD|AUD|NZD|SGD|HKD|MXN|EUR|GBP)\b/i.test(after)
    ) {
      issue("currency");
      continue;
    }
    const phrase = `${before} ${match[0]}`.trim();
    if (
      /^\s*(?:extra|more|over budget)\b/i.test(after) ||
      /\b(?:flexibility|stretch by|extra)\s*$/i.test(before)
    )
      add(
        "flexibility",
        value,
        `${match[0]}${after.match(/^\s*(?:extra|more|over budget)\b/i)?.[0] ?? ""}`,
      );
    else if (
      /\b(?:shipping|delivery)\b/i.test(before) ||
      /^\s*(?:shipping|delivery)\b/i.test(after)
    )
      add("ship", value, phrase);
    else if (/\b(?:target|around|roughly|about|aim|prefer)\b/i.test(before))
      add("spending", value, phrase, "preferred");
    else if (
      (!negative(before) || /\bno more than\b/i.test(before)) &&
      (/\b(?:under|below|less than|budget|up to|max(?:imum)?|cap|at most|no more than|spend)\b/i.test(
        before,
      ) ||
        /^\s*(?:budget|ceiling)\b/i.test(after))
    ) {
      add("budget", value, phrase);
      add(
        "exclusive",
        /\b(?:under|below|less than)\b/i.test(before),
        phrase,
        "required",
        "derived",
      );
    }
  }
  if (/[€£¥]|\b(?:CAD|AUD|EUR|GBP|JPY)\s+\d/i.test(text)) issue("currency");
  for (const [key, indicator] of [
    ["tax", "tax(?:es)?"],
    ["shippingBudget", "shipping"],
  ] as const) {
    const match = new RegExp(
      String.raw`\b(including|include|excluding|before|without)\s+${indicator}\b`,
      "i",
    ).exec(text);
    if (match) add(key, /^includ/i.test(match[1]), match[0]);
  }
  for (const match of text.matchAll(
    /\b(\d{1,6}(?:\.\d{1,2})?)\s*(GiB|GB|TiB|TB)\s*(?:of\s+)?(VRAM|(?:GPU|video) memory|(?:system )?RAM|(?:(?:NVMe|SATA|M\.2)\s+)?(?:SSDs?|HDDs?|hard drives?|storage))\b/gi,
  )) {
    const field = /vram|gpu|video/i.test(match[3])
      ? "vram"
      : /ram/i.test(match[3])
        ? "ram"
        : "storage";
    const before = preceding(text, match.index);
    if (negative(before)) continue;
    const multiplier =
      field === "storage"
        ? new RegExp(String.raw`${countWord}\s*(?:[×x]\s*)?$`, "i").exec(before)
        : null;
    const number =
      (multiplier ? count(multiplier[1]) : 1) *
      units(match[1], match[2], field !== "storage");
    add(
      field,
      number,
      multiplier
        ? `${multiplier[0]} ${match[0]}`
        : `${before.split(/\s+/).slice(-3).join(" ")} ${match[0]}`.trim(),
      importance(before),
      multiplier || !/gib/i.test(match[2]) ? "derived" : "explicit",
    );
  }
  for (const match of text.matchAll(
    /\b(?:RAM|VRAM|storage)\s*(?:of|:|at least|min(?:imum)?)?\s*(\d{1,6}(?:\.\d{1,2})?)\s*(GiB|GB|TiB|TB)\b/gi,
  )) {
    const field = /^VRAM/i.test(match[0])
      ? "vram"
      : /^RAM/i.test(match[0])
        ? "ram"
        : "storage";
    const before = preceding(text, match.index);
    if (!negative(before))
      add(
        field,
        units(match[1], match[2], field !== "storage"),
        match[0],
        importance(before),
        "derived",
      );
  }
  if (rows.some(({ field }) => field === "ram")) {
    for (const match of text.matchAll(
      /\b(?:but|however|although)\s*,?\s*(\d{1,6})\s*(GiB|GB|TiB|TB)\s+(?:is|would be|may be|could be)\s+(?:sufficient|enough|fine)\b/gi,
    )) {
      add(
        "ram",
        units(match[1], match[2], true),
        match[0],
        "preferred",
        "derived",
      );
    }
  }
  for (const match of text.matchAll(
    new RegExp(
      String.raw`\b${countWord}\s+(?:regular\s+|external\s+)?monitors?\b`,
      "gi",
    ),
  )) {
    const before = preceding(text, match.index);
    if (!negative(before))
      add(
        "monitors",
        count(match[1]),
        match[0],
        importance(before, "required") === "optional"
          ? "optional"
          : /prefer/i.test(before)
            ? "preferred"
            : "required",
      );
  }
  const wacom = /\bWacom One(?:\s+14\b)|\bDTC141\b/i.exec(text);
  if (wacom && !negative(preceding(text, wacom.index))) {
    const before = preceding(text, wacom.index);
    const amount = new RegExp(String.raw`${countWord}\s*\s$`, "i").exec(
      text.slice(Math.max(0, wacom.index - 16), wacom.index),
    );
    add(
      "penDisplays",
      amount ? count(amount[1]) : 1,
      wacom[0],
      /prefer/i.test(before) ? "preferred" : "required",
      amount ? "explicit" : "derived",
    );
  } else if (
    /\b(?:Wacom|pen display|drawing display)\b/i.test(text) &&
    !/\b(?:no|without|don['’]t need)\s+(?:a\s+)?(?:Wacom|pen display)/i.test(
      text,
    )
  )
    issue("peripheral");
  if (/\bWacom Converter Kit|ACK45719Z\b/i.test(text))
    add(
      "converter",
      true,
      text.match(/\bWacom Converter Kit|ACK45719Z\b/i)![0],
      "optional",
    );
  for (const match of text.matchAll(
    /\b(Windows|Ubuntu|Debian|Fedora|Linux Mint|Arch Linux|openSUSE|RHEL|Linux)(?:\s+(\d{1,3}(?:\.\d{1,4}){0,3}))?\b/gi,
  )) {
    if (
      negative(preceding(text, match.index)) ||
      /-only\s+(?:software|app|application)/i.test(
        text.slice(
          match.index + match[0].length,
          match.index + match[0].length + 24,
        ),
      )
    )
      continue;
    const os = match[1].toLowerCase();
    add(
      "family",
      os === "windows" ? "windows" : "linux",
      match[0],
      "required",
      os === "linux" || os === "windows" ? "explicit" : "derived",
    );
    const distro = {
      ubuntu: "Ubuntu",
      debian: "Debian",
      fedora: "Fedora",
      "linux mint": "Linux Mint",
      "arch linux": "Arch",
      opensuse: "openSUSE",
      rhel: "RHEL",
    }[os];
    if (distro) add("distribution", distro, match[0]);
    if (match[2]) add("osVersion", match[2], match[0]);
  }
  if (
    /Windows.only (?:software|app)/i.test(text) &&
    rows.some(({ field, value }) => field === "family" && value === "linux")
  )
    issue("operating-system");
  for (const [key, pattern] of [
    ["kernel", /\bkernel\s+(\d+(?:\.\d+){1,4})/i],
    ["driver", /\bdriver\s+(\d+(?:\.\d+){1,4})/i],
  ] as const) {
    const match = pattern.exec(text);
    if (match) add(key, match[1], match[0]);
  }
  for (const match of text.matchAll(/\bCUDA\b/gi)) {
    const isNegative =
      negative(preceding(text, match.index)) ||
      /^\s+(?:is\s+)?(?:unnecessary|not needed|not required)\b/i.test(
        text.slice(match.index + 4, match.index + 32),
      );
    add(
      "cuda",
      !isNegative,
      `${preceding(text, match.index).split(/\s+/).slice(-4).join(" ")} ${match[0]}`.trim(),
      isNegative ? "optional" : "required",
    );
  }
  const positiveCuda = rows.some(
    ({ field, value }) => field === "cuda" && value === true,
  );
  const foundWork = workloads.flatMap(([key, pattern]) => {
    const match = pattern.exec(text);
    if (
      !match ||
      negative(preceding(text, match.index)) ||
      (key === "linux" && !/\blinux\s+workstation\b/i.test(text)) ||
      (key === "machine-learning" && /^CUDA$/i.test(match[0]) && !positiveCuda)
    )
      return [];
    return [{ key, match }];
  });
  if (foundWork.length) {
    const main = foundWork[0];
    add("primary", main.key, main.match[0], "required", "derived");
    if (foundWork.length > 1)
      add(
        "secondary",
        foundWork.slice(1).map(({ key }) => key),
        foundWork
          .slice(1)
          .map(({ match }) => match[0])
          .join(", "),
        "preferred",
        "derived",
      );
  }
  const cards: [Field, RegExp, (value: string) => string][] = [
    [
      "cpuVendor",
      /\b(AMD|Intel)\s+(?:CPU|processor|platform)\b/gi,
      (v) => (v.toUpperCase() === "AMD" ? "AMD" : "Intel"),
    ],
    [
      "gpuVendor",
      /\b(NVIDIA|AMD|Intel)\s+(?:GPU|graphics(?: card)?|only)\b/gi,
      (v) => (v.toUpperCase() === "INTEL" ? "Intel" : v.toUpperCase()),
    ],
    [
      "platform",
      /\b(AM[45]|LGA[ -]?(?:1700|1851))\b/gi,
      (v) => v.replace(/[ -]/g, "").toUpperCase(),
    ],
    ["ddr", /\b(DDR[45])\b/gi, (v) => v.toUpperCase()],
    [
      "storageInterface",
      /\b(NVMe|SATA|SAS)\s+(?:SSD|HDD|drive|storage)/gi,
      (v) => (/^nvme$/i.test(v) ? "NVMe" : v.toUpperCase()),
    ],
    [
      "case",
      /\b(Micro[ -]?ATX|mATX|Mini[ -]?ITX|E[ -]?ATX|ATX)(?:\s+(or smaller|case|enclosure))?\b/gi,
      (v) =>
        /micro|^matx$/i.test(v)
          ? "mATX"
          : /^mini/i.test(v)
            ? "Mini-ITX"
            : /^e/i.test(v)
              ? "E-ATX"
              : "ATX",
    ],
  ];
  for (const [key, pattern, normalize] of cards)
    for (const match of text.matchAll(pattern)) {
      const before = preceding(text, match.index);
      if (
        negative(before) ||
        (key === "case" && !match[2] && !/\bcase\b/i.test(before))
      )
        continue;
      const after = text.slice(
        match.index + match[0].length,
        match.index + match[0].length + 8,
      );
      const priority = /\bonly\b/i.test(match[0] + after)
        ? "required"
        : importance(before, "preferred");
      add(key, normalize(match[1]), match[0], priority);
      if (key === "case" && match[2] === "or smaller")
        add("smaller", true, match[0], priority);
    }
  const dimensions: [Field, RegExp][] = [
    ["cores", /\b(\d{1,3})[- ](?:CPU\s+)?cores?\b/i],
    [
      "volume",
      /\b(?:case|chassis|volume)\s*(?:under|below|at most|max(?:imum)?(?: of)?)?\s*(\d{1,3})\s*(?:L\b|lit(?:er|re)s?\b)/i,
    ],
    [
      "width",
      /\b(?:max(?:imum)? )?(?:case )?width\s*(?:of|:|under|at most)?\s*(\d{1,4})\s*mm\b/i,
    ],
    [
      "height",
      /\b(?:max(?:imum)? )?(?:case )?height\s*(?:of|:|under|at most)?\s*(\d{1,4})\s*mm\b/i,
    ],
    [
      "depth",
      /\b(?:max(?:imum)? )?(?:case )?depth\s*(?:of|:|under|at most)?\s*(\d{1,4})\s*mm\b/i,
    ],
    [
      "watts",
      /\b(?:system power|power consumption|power draw|draw)\s*(?:under|below|at most|max(?:imum)?(?: of)?)?\s*(\d{2,4})\s*(?:W\b|watts?\b)/i,
    ],
    ["refresh", /\b(\d{2,4})\s*Hz\b/i],
    [
      "usb",
      new RegExp(String.raw`\b${countWord}\s+USB(?: data)? ports?\b`, "i"),
    ],
    [
      "expansion",
      new RegExp(
        String.raw`\b${countWord}\s+(?:additional\s+|free\s+|spare\s+)PCIe\s*x1\s+slots?\b`,
        "i",
      ),
    ],
  ];
  for (const [key, pattern] of dimensions) {
    const match = pattern.exec(text);
    if (match && !negative(preceding(text, match.index)))
      add(
        key,
        count(match[1]),
        match[0],
        importance(preceding(text, match.index)),
      );
  }
  const resolution =
    /\b(1080p|1440p|4K|5K|8K|1920\s*[x×]\s*1080|2560\s*[x×]\s*1440|3840\s*[x×]\s*2160)\b/i.exec(
      text,
    );
  if (resolution) {
    const value =
      {
        "1080p": "1920×1080",
        "1440p": "2560×1440",
        "4k": "3840×2160",
        "5k": "5120×2880",
        "8k": "7680×4320",
      }[resolution[1].toLowerCase()] ??
      resolution[1].replace(/\s/g, "").replace(/x/i, "×");
    add("resolution", value, resolution[0], "required", "derived");
  }
  for (const [value, pattern] of [
    ["HDMI", /\bHDMI\b/i],
    ["DP", /\bDisplayPort\b(?!\s+Alt)/i],
    [
      "USB-C DP Alt Mode",
      /\bUSB[- ]C\s+(?:video|(?:DisplayPort\s+)?Alt Mode)\b/i,
    ],
    ["Thunderbolt video", /\bThunderbolt\s+(?:video|displays?)\b/i],
    ["USB4 video", /\bUSB4\s+(?:video|displays?)\b/i],
  ] as const) {
    const match = pattern.exec(text);
    if (match && !negative(preceding(text, match.index)))
      add(
        "connection",
        value,
        match[0],
        importance(preceding(text, match.index)),
      );
  }
  const network = (
    [
      ["ethernet", /\bEthernet\b/i],
      ["wifi", /\bWi[- ]?Fi\b/i],
      ["bluetooth", /\bBluetooth\b/i],
    ] as const
  ).flatMap(([name, pattern]) => {
    const match = pattern.exec(text);
    return match && !negative(preceding(text, match.index))
      ? [{ name, phrase: match[0] }]
      : [];
  });
  if (network.length)
    add(
      "network",
      network.map(({ name }) => name),
      network.map(({ phrase }) => phrase).join(", "),
    );
  const allow: string[] = [];
  const exclude: string[] = [];
  const allowPhrases: string[] = [];
  const excludePhrases: string[] = [];
  for (const [id, pattern] of Object.entries(aliases)) {
    for (const match of text.matchAll(new RegExp(pattern.source, "gi"))) {
      const left = preceding(text, match.index);
      const right = text.slice(
        match.index + match[0].length,
        match.index + match[0].length + 32,
      );
      if (
        negative(left) ||
        /\bexcept\s*$/i.test(left) ||
        /^\s+(?:is\s+)?(?:excluded|only in.store)\b/i.test(right)
      ) {
        exclude.push(id);
        excludePhrases.push(
          `${left.split(/\s+/).slice(-3).join(" ")} ${match[0]}`.trim(),
        );
      } else if (
        !/^\s+Prime\b/i.test(right) &&
        (id !== "micro-center" || /\b(?:from|use|include|only)\b/i.test(left))
      ) {
        allow.push(id);
        allowPhrases.push(match[0]);
      }
    }
  }
  if (allow.length && !/\bother approved\b/i.test(text))
    add("allow", [...new Set(allow)], allowPhrases.join(", "));
  if (exclude.length)
    add("exclude", [...new Set(exclude)], excludePhrases.join(", "));
  if (allow.some((id) => exclude.includes(id)))
    issues.push({
      code: "conflict",
      field: "allow",
      message: "A retailer is both included and excluded.",
    });
  const condition = [
    ...text.matchAll(
      /\b(only\s+)?(new|used|refurbished|second.hand)\b(?=\s*(?:components?|parts?|hardware|only|or\b|and\b|(?:are|is)\s+(?:fine|acceptable)|[,.!?;]|$))/gi,
    ),
  ].filter((match) => !negative(preceding(text, match.index)));
  if (condition.length) {
    const groups = [
      ...new Set(
        condition.map((match) =>
          /^second/i.test(match[2]) ? "used" : match[2].toLowerCase(),
        ),
      ),
    ];
    const strict = condition.filter(
      (match) =>
        match[1] ||
        /^\s+only\b/i.test(text.slice(match.index + match[0].length)),
    );
    if (
      strict.length &&
      groups.length > 1 &&
      !/\b(?:new|used|refurbished)\s+or\s+(?:new|used|refurbished)\b/i.test(
        text,
      )
    ) {
      for (const match of condition)
        add(
          "condition",
          [/^second/i.test(match[2]) ? "used" : match[2].toLowerCase()],
          match[0],
        );
    } else
      add("condition", groups, condition.map((match) => match[0]).join(", "));
  }
  for (const match of text.matchAll(
    /\bfree (?:home delivery|delivery|shipping)\b/gi,
  )) {
    const before = preceding(text, match.index);
    if (!negative(before))
      add(
        "free",
        true,
        match[0],
        /prefer/i.test(before) ? "preferred" : "required",
      );
  }
  const paid =
    /\b(?:paid (?:shipping|delivery) (?:is )?(?:acceptable|allowed|fine)|(?:can|will) pay for (?:shipping|delivery))\b/i.exec(
      text,
    );
  if (paid) {
    if (rows.some(({ field }) => field === "free")) issue("delivery");
    add("free", false, paid[0], "required");
  }
  const zip =
    /\b(?:ZIP(?: code)?|ship to)\s*[:#]?\s*(\d{5})(?:-\d{4})?\b/i.exec(text);
  if (zip) add("zip", zip[1], zip[0]);
  const marketplace = /\b(?:third.party|marketplace) sellers?\b/i.exec(text);
  if (marketplace)
    add(
      "marketplace",
      !negative(preceding(text, marketplace.index)),
      marketplace[0],
    );
  const memberships = [
    ...text.matchAll(/\b(Amazon Prime|Walmart\+|My Best Buy Plus)(?!\w)/gi),
  ].map((match) =>
    ["Amazon Prime", "Walmart+", "My Best Buy Plus"].find(
      (entry) => entry.toLowerCase() === match[1].toLowerCase(),
    )!,
  );
  if (memberships.length)
    add(
      "memberships",
      [...new Set(memberships)],
      memberships.join(", "),
      "optional",
    );
  const cooling = /\b(air|liquid|water)[ -]cool(?:ed|ing|er)\b/i.exec(text);
  if (cooling && !negative(preceding(text, cooling.index)))
    add(
      "cooling",
      /^air/i.test(cooling[1]) ? "air" : "liquid",
      cooling[0],
      importance(preceding(text, cooling.index), "preferred"),
    );
  const timing =
    /\b(buy now|purchase now|wait for (?:a )?sale|flexible timing)\b/i.exec(
      text,
    );
  if (timing)
    add(
      "timing",
      /^wait/i.test(timing[0])
        ? "wait-for-sale"
        : /^flexible/i.test(timing[0])
          ? "flexible"
          : "now",
      timing[0],
      "preferred",
    );
  const acceleration = /\bGPU acceleration\b/i.exec(text);
  if (acceleration)
    add(
      "acceleration",
      !negative(preceding(text, acceleration.index)),
      acceleration[0],
    );
  const priorities = (
    [
      [
        "energy",
        /\b(?:low(?:er)? (?:electricity|power|energy)(?: consumption| use)?|energy.efficient|power.efficient)\b/i,
      ],
      ["quiet", /\b(?:quiet|low noise|silent)\b/i],
      ["compact", /\b(?:compact|small form factor)\b/i],
      ["cost", /\b(?:economical|affordable|budget.friendly)\b/i],
      ["upgrade", /\b(?:upgrad(?:eable|ability)|upgrade potential)\b/i],
      [
        "ownership",
        /\b(?:electricity cost|operating costs?|ownership cost)\b/i,
      ],
    ] as const
  ).flatMap(([key, pattern]) => {
    const match = pattern.exec(text);
    return match && !negative(preceding(text, match.index))
      ? [{ key, phrase: match[0] }]
      : [];
  });
  if (priorities.length)
    add(
      "objective",
      priorities.map(({ key }) => key),
      priorities.map(({ phrase }) => phrase).join(", "),
      "preferred",
    );
  if (!rows.some(({ field }) => field === "budget")) issue("budget");
  if (!rows.some(({ field }) => field === "primary")) issue("workload");
  if (
    (rows.some(({ field }) => field === "refresh") &&
      !rows.some(({ field }) => field === "resolution")) ||
    (rows.some(
      ({ field }) => field === "resolution" || field === "connection",
    ) &&
      !rows.some(({ field }) => field === "monitors"))
  )
    issue("display-mode");
  return { rows: rows.slice(0, 120), issues };
}
