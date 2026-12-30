"use client";

import { useEffect, useState } from "react";

export function OfflineAccess() {
  const [waiting, setWaiting] = useState<ServiceWorker>();
  const [offline, setOffline] = useState(false);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    const connection = () => setOffline(!navigator.onLine);
    connection();
    window.addEventListener("online", connection);
    window.addEventListener("offline", connection);
    return () => {
      window.removeEventListener("online", connection);
      window.removeEventListener("offline", connection);
    };
  }, []);

  useEffect(() => {
    if (
      process.env.NODE_ENV !== "production" ||
      !window.isSecureContext ||
      !("serviceWorker" in navigator)
    )
      return;
    let active = true;
    let registration: ServiceWorkerRegistration | undefined;
    let worker: ServiceWorker | undefined;
    const check = () => {
      if (active) setWaiting(registration?.waiting ?? undefined);
    };
    const installing = () => {
      worker?.removeEventListener("statechange", check);
      worker = registration?.installing ?? undefined;
      worker?.addEventListener("statechange", check);
      check();
    };
    void navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .then((result) => {
        if (!active) return;
        registration = result;
        registration.addEventListener("updatefound", installing);
        installing();
      })
      .catch(() => {});
    return () => {
      active = false;
      worker?.removeEventListener("statechange", check);
      registration?.removeEventListener("updatefound", installing);
    };
  }, []);

  useEffect(() => {
    if (!updating) return;
    const reload = () => window.location.reload();
    navigator.serviceWorker.addEventListener("controllerchange", reload);
    waiting?.postMessage("activate-update");
    return () =>
      navigator.serviceWorker.removeEventListener("controllerchange", reload);
  }, [updating, waiting]);

  return (
    <div className="offline-access">
      <a href="/offline/index.html">Offline planner</a>
      {offline && <small role="status">Offline</small>}
      {waiting && (
        <button
          type="button"
          disabled={updating}
          onClick={() => setUpdating(true)}
        >
          {updating ? "Updating…" : "Update ready"}
        </button>
      )}
    </div>
  );
}
