"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { endOwnerSession } from "@/components/layout/owner-session";

export function OwnerAccess({
  signedIn,
  configured,
  failed,
}: {
  signedIn: boolean;
  configured: boolean;
  failed: boolean;
}) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function change() {
    setBusy(true);
    setStatus("");
    try {
      const response = await fetch(
        signedIn ? "/api/auth/sign-out" : "/api/auth/sign-in/social",
        {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            signedIn ? {} : { provider: "github", callbackURL: "/settings" },
          ),
        },
      );
      if (!response.ok) throw new Error();
      if (signedIn) {
        endOwnerSession();
        window.location.replace(new URL("/settings", window.location.origin));
      } else {
        const result = (await response.json()) as { url?: string };
        const target = new URL(result.url ?? "");
        if (
          target.origin !== "https://github.com" ||
          target.pathname !== "/login/oauth/authorize"
        )
          throw new Error();
        window.location.assign(target.href);
      }
    } catch {
      setStatus(
        "Sign-in or sign-out was unavailable. Try again from this page.",
      );
      setBusy(false);
    }
  }

  return (
    <>
      <Badge tone={signedIn ? "green" : "accent"}>
        {signedIn ? "Owner signed in" : "Demo mode"}
      </Badge>
      {configured ? (
        <div>
          <Button type="button" onClick={change} disabled={busy}>
            {signedIn ? "Sign out" : "Sign in with GitHub"}
          </Button>
        </div>
      ) : (
        <p className="muted">Owner sign-in is disabled in this deployment.</p>
      )}
      {(status || failed) && (
        <p role="alert" className="form-error">
          {status || "GitHub sign-in did not authorize this session."}
        </p>
      )}
    </>
  );
}
