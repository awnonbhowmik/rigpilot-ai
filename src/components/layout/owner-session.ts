"use client";

import { useEffect } from "react";

const signedOut = "rigpilot-owner-signed-out";

export function endOwnerSession() {
  try {
    localStorage.setItem(signedOut, new Date().toISOString());
  } catch {
    // Server revocation still applies when browser storage is unavailable.
  }
}

export function useOwnerSessionGuard(owner: boolean) {
  useEffect(() => {
    if (!owner) return;
    let lastChecked = Date.now();
    let active = true;
    function storage(event: StorageEvent) {
      if (event.key === signedOut) window.location.reload();
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload();
    }
    async function verify() {
      if (
        document.visibilityState !== "visible" ||
        Date.now() - lastChecked < 15_000
      )
        return;
      lastChecked = Date.now();
      try {
        const response = await fetch("/api/owner/session", {
          cache: "no-store",
        });
        if (active && response.status === 401) window.location.reload();
      } catch {
        // A disconnected tab can retry when it returns to the foreground.
      }
    }
    window.addEventListener("storage", storage);
    window.addEventListener("pageshow", restore);
    document.addEventListener("visibilitychange", verify);
    return () => {
      active = false;
      window.removeEventListener("storage", storage);
      window.removeEventListener("pageshow", restore);
      document.removeEventListener("visibilitychange", verify);
    };
  }, [owner]);
}
