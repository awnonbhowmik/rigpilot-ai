import type { Metadata } from "next";
import Script from "next/script";
import { headers } from "next/headers";
import "@fontsource-variable/figtree/wght.css";
import "@fontsource-variable/manrope/wght.css";
import { getOwner } from "@/lib/auth/auth.server";
import { AppShell } from "@/components/layout/app-shell";
import "../styles/globals.css";

export const metadata: Metadata = {
  title: { default: "RigPilot AI", template: "%s | RigPilot AI" },
  icons: {
    icon: { url: "/icons/rigpilot.svg", type: "image/svg+xml", sizes: "any" },
  },
  description:
    "Plan PC builds, check component compatibility, and track your hardware budget.",
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const incoming = await headers();
  const nonce = incoming.get("x-nonce") ?? undefined;
  const owner = Boolean(await getOwner());
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <body>
        <Script src="/theme.js" strategy="beforeInteractive" nonce={nonce} />
        <AppShell owner={owner}>{children}</AppShell>
      </body>
    </html>
  );
}
