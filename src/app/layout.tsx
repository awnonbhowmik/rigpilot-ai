import type { Metadata } from "next";
import Script from "next/script";
import "@fontsource-variable/figtree/wght.css";
import "@fontsource-variable/manrope/wght.css";
import { AppShell } from "@/components/layout/app-shell";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "RigPilot AI", template: "%s | RigPilot AI" },
  description:
    "Plan PC builds, check component compatibility, and track your hardware budget.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <body>
        <Script src="/theme.js" strategy="beforeInteractive" />
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
