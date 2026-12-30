# Installation and offline planning

RigPilot AI publishes a standalone web app manifest and local 192 px, 512 px, and maskable icons. On a supported browser, open the installed-app controls from the browser menu. The site needs HTTPS outside of localhost. The service worker installs after the public shell loads. When an update is ready, the sidebar lets you apply it and reload. [Next.js PWA guide](https://nextjs.org/docs/app/guides/progressive-web-apps) · [Browser installability guidance](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable)

## Available offline

Open **Offline planner** in the sidebar. The public shell and 131-part optimizer pool are saved when the service worker installs. Use **Download public catalog** while online to save the 634-part browsing snapshot.

- Edit the same anonymous draft used by Manual Builder. Locked parts retain their existing protection.
- Interpret a workload locally, review the proposed requirements, and run compatibility rules with bundled evidence.
- Generate bounded build options in a local worker. Results show their search limits and omit retailer prices. The offline planner keeps proposals in memory until the browser page closes.
- View cached product photos with credits and model illustrations. The planner includes shared hardware figures and loads the model-specific thumbnails on demand.

Public catalog snapshots may be stale. Check current availability, shipping, tax and pricing online before purchase. The offline planner reads the anonymous draft storage key. It keeps interpreted workload text, results and private workspace records out of its caches.

## Cache boundaries

The service worker uses a versioned, same-origin cache for a small set of public app files, catalog and benchmark snapshots, their licensing notices, and approved local visual assets. Runtime entries are capped at 96. The worker fetches public assets without credentials, rejects redirects and private or no-store responses, and checks the expected media type. The version includes the bundled images. A new active version clears obsolete RigPilot public caches.

The worker does not store Next.js document or RSC responses. Network failure on the explicitly listed planner routes opens the standalone public shell. Auth routes, private API calls, saved builds, inventory, purchases, watches, private measurements and retailer responses use the online application path. Logout and session revocation retain their existing behavior.

The offline bundles are built from the existing TypeScript rules during `npm run build` and `npm run dev`. Local production builds exercise registration and installation. See the [testing guide](../development/testing.md) for the browser command.
