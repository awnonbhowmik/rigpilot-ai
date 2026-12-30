import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import exactVisuals from "./data/hardware/exact-visuals-v1.json";
import renderedVisualIds from "./data/hardware/rendered-visuals-v1.json";
import legacyImageModels from "./data/hardware/legacy-image-models.json";

const exactPaths = new Map(
  exactVisuals.map(({ id, productImage }) => [id, productImage]),
);
const renderedIds = new Set(renderedVisualIds);

export default function config(phase: string): NextConfig {
  const revision = process.env.COMMIT_REF ?? process.env.GITHUB_SHA;
  const context = process.env.CONTEXT;
  return {
    env: {
      RIGPILOT_BUILD_REVISION:
        revision && /^[a-f0-9]{40}$/i.test(revision)
          ? revision.toLowerCase()
          : "",
      RIGPILOT_BUILD_TIMESTAMP:
        phase === PHASE_PRODUCTION_BUILD ? new Date().toISOString() : "",
      RIGPILOT_PUBLIC_ONLY:
        context === "deploy-preview" || context === "branch-deploy"
          ? "true"
          : "false",
    },
    poweredByHeader: false,
    agentRules: false,
    experimental: { agentUpgrade: false },
    devIndicators: false,
    async redirects() {
      return [
        {
          source: "/icon.svg",
          destination: "/icons/rigpilot.svg",
          permanent: false,
        },
        ...Object.entries(legacyImageModels).flatMap(([name, id]) => {
          const exact = exactPaths.get(id);
          return ["", "-thumb"].flatMap((suffix) => {
            const rendered = `/hardware-images/rendered-${id}${suffix}.webp`;
            const destination =
              (suffix ? exact?.thumbnailPath : exact?.path) ?? rendered;
            const legacy = `${name}${suffix}.webp`;
            const sources = [
              `/catalog-data/images/${legacy}`,
              `/hardware-images/${legacy}`,
            ];
            if (exact && !renderedIds.has(id)) sources.push(rendered);
            return sources
              .filter((source) => source !== destination)
              .map((source) => ({
                source,
                destination,
                permanent: false,
              }));
          });
        }),
      ];
    },
    async headers() {
      const headers = [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        {
          key: "Permissions-Policy",
          value: "camera=(), microphone=(), geolocation=()",
        },
        {
          key: "Content-Security-Policy",
          value:
            "base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'",
        },
      ];
      if (process.env.NODE_ENV === "production") {
        headers.push({
          key: "Strict-Transport-Security",
          value: "max-age=31536000",
        });
      }
      return [
        { source: "/:path*", headers },
        {
          source: "/sw.js",
          headers: [
            {
              key: "Cache-Control",
              value: "no-cache, no-store, must-revalidate",
            },
            {
              key: "Content-Security-Policy",
              value:
                "default-src 'self'; script-src 'self'; connect-src 'self'",
            },
          ],
        },
        {
          source: "/offline/index.html",
          headers: [
            {
              key: "Content-Security-Policy",
              value:
                "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
            },
          ],
        },
      ];
    },
  };
}
