const destinations: Record<string, { id: string; path: RegExp }> =
  Object.fromEntries(
    [
      ["amazon.com", "amazon", /\/(?:dp|gp\/product)\/[a-z0-9]{10}(?:\/|$)/i],
      [
        "newegg.com",
        "newegg",
        /\/(?:p\/[a-z0-9-]+|product\/product\.aspx)(?:\/|$)/i,
      ],
      ["bestbuy.com", "best-buy", /\/(?:site|product)\/.+/i],
      ["walmart.com", "walmart", /^\/ip\/(?:.+\/)?\d+\/?$/i],
      ["bhphotovideo.com", "bh-photo", /^\/c\/product\/\d+/i],
      ["adorama.com", "adorama", /^\/(?:p\/)?[a-z0-9_-]+\.html$/i],
      ["microcenter.com", "micro-center", /^\/product\/\d+/i],
    ].map(([host, id, path]) => [host, { id, path }]),
  ) as Record<string, { id: string; path: RegExp }>;

export function safeWebUrl(input: string | undefined) {
  if (!input || input.length > 2000) return undefined;
  try {
    const url = new URL(input);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port ||
      !url.hostname.includes(".")
    )
      return undefined;
    return url;
  } catch {
    return undefined;
  }
}

export function retailerDestination(input: string | undefined) {
  const url = safeWebUrl(input);
  if (!url) return undefined;
  const hostname = url.hostname.toLowerCase().replace(/^www\./, "");
  const target = Object.hasOwn(destinations, hostname)
    ? destinations[hostname]
    : undefined;
  if (
    !target ||
    !target.path.test(url.pathname) ||
    /redirect|\/out\//i.test(url.pathname)
  )
    return undefined;
  const preferred = new Set([
    "item",
    "skuid",
    "seller",
    "sellerid",
    "seller_id",
    "condition",
    "m",
    "smid",
    "psc",
    "th",
  ]);
  for (const key of [...url.searchParams.keys()]) {
    if (!preferred.has(key.toLowerCase())) url.searchParams.delete(key);
  }
  url.hash = "";
  return { id: target.id, url: url.href };
}
