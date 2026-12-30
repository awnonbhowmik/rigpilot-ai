import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import legacyImageModels from "./data/hardware/legacy-image-models.json";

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
        {
          source: "/catalog/photo-credits",
          destination: "/catalog",
          permanent: false,
        },
        ...Object.entries(legacyImageModels).flatMap(([name, id]) =>
          ["", "-thumb"].flatMap((suffix) =>
            ["/catalog-data/images", "/hardware-images"].map((directory) => ({
              source: `${directory}/${name}${suffix}.webp`,
              destination: `/hardware-images/rendered-${id}${suffix}.webp`,
              permanent: false,
            })),
          ),
        ),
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
