/* global __PUBLIC_CACHE_VERSION__, __FIGURE_PATHS__ */
const prefix = "rigpilot-public-";
const version = prefix + __PUBLIC_CACHE_VERSION__;
const shell = "/offline/index.html";
const notices = new Set([
  "/catalog-data/LICENSE.txt",
  "/catalog-data/UPSTREAM-NOTICE.md",
]);
const mandatory = new Set([
  shell,
  "/offline/planner.css",
  "/offline/planner.js",
  "/offline/optimizer.js",
  "/icons/rigpilot.svg",
  "/theme.js",
  "/catalog-data/optimizer.json",
  ...notices,
  ...__FIGURE_PATHS__,
]);
const data = new Set([
  "/catalog-data/discovery.json",
  "/catalog-data/sample.json",
  "/benchmark-data/blender.json",
  "/benchmark-data/README.md",
  "/icons/rigpilot-192.png",
  "/icons/rigpilot-512.png",
  "/icons/rigpilot-maskable.png",
]);
const allowedNavigation = new Set([
  "/",
  "/dashboard",
  "/catalog",
  "/builder",
  "/builder/manual",
  "/optimizer",
  shell,
]);
const imagePath =
  /^\/hardware-images\/(?:exact|ai|renders\/[a-z-]+)\/[a-z0-9-]+\.webp$/;
const runtimeLimit = 96;

function expectedType(path) {
  if (path.endsWith(".js")) return /javascript/;
  if (path.endsWith(".html")) return /^text\/html/;
  if (path.endsWith(".css")) return /^text\/css/;
  if (path.endsWith(".json")) return /^(?:application|text)\/json/;
  if (path.endsWith(".webp")) return /^image\/webp/;
  if (path.endsWith(".svg")) return /^image\/svg\+xml/;
  if (path.endsWith(".png")) return /^image\/png/;
  return /^text\//;
}

async function fetchPublic(path) {
  const response = await fetch(path, {
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
  });
  if (
    !response.ok ||
    response.redirected ||
    !expectedType(path).test(response.headers.get("Content-Type") ?? "") ||
    /(?:private|no-store)/i.test(response.headers.get("Cache-Control") ?? "")
  ) {
    throw new Error("Public asset was unavailable.");
  }
  return response;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(version);
      try {
        const downloads = await Promise.all(
          [...mandatory].map(async (path) => [path, await fetchPublic(path)]),
        );
        for (const [path, response] of downloads)
          await cache.put(path, response);
      } catch (error) {
        await caches.delete(version);
        throw error;
      }
    })(),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      await Promise.all(
        (await caches.keys())
          .filter((key) => key.startsWith(prefix) && key !== version)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("message", (event) => {
  if (event.data === "activate-update") event.waitUntil(self.skipWaiting());
});

let pendingWrite = Promise.resolve();
function remember(cache, path, response) {
  const pending = pendingWrite.then(async () => {
    const runtime = (await cache.keys()).filter(
      (request) => !mandatory.has(new URL(request.url).pathname),
    );
    // Evict before putting so simultaneous responses keep the same upper bound.
    if (!runtime.some((request) => new URL(request.url).pathname === path)) {
      while (runtime.length >= runtimeLimit)
        await cache.delete(runtime.shift());
    }
    await cache.put(path, response);
  });
  pendingWrite = pending.catch(() => {});
  return pending;
}

async function publicAsset(path) {
  const cache = await caches.open(version);
  const cached = await cache.match(path);
  if (mandatory.has(path) && cached) return cached;
  try {
    const response = await fetchPublic(path);
    await remember(cache, path, response.clone()).catch(() => {});
    return response;
  } catch {
    if (cached) return cached;
    return new Response("This public asset has not been downloaded.", {
      status: 503,
    });
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.search ||
    request.headers.has("Range")
  )
    return;
  const path = url.pathname;
  if (path === shell || notices.has(path)) {
    event.respondWith(publicAsset(path));
  } else if (request.mode === "navigate" && allowedNavigation.has(path)) {
    // Fetch ordinary pages as requested. Only the standalone public shell may be served from storage.
    event.respondWith(fetch(request).catch(() => publicAsset(shell)));
  } else if (
    request.mode !== "navigate" &&
    (mandatory.has(path) || data.has(path) || imagePath.test(path))
  ) {
    event.respondWith(publicAsset(path));
  }
});
