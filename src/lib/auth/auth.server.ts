import "server-only";

import { headers } from "next/headers";
import { cache } from "react";
import { privateDatabase, privateStore } from "@/lib/database/private";
import {
  publicOnlyDeployment,
  serverEnvironment,
} from "@/lib/security/environment";
import { createOwnerAuth } from "./config";
import { authorizedUser } from "./owner";

let instance: ReturnType<typeof createOwnerAuth> | undefined;

export function authSettings() {
  if (publicOnlyDeployment()) return null;
  let env;
  try {
    env = serverEnvironment();
  } catch {
    return null;
  }
  if (
    !env.AUTH_BASE_URL ||
    !env.AUTH_SECRET ||
    !env.GITHUB_CLIENT_ID ||
    !env.GITHUB_CLIENT_SECRET ||
    !env.OWNER_GITHUB_ID ||
    !env.PRIVATE_DATABASE_URL
  )
    return null;
  const url = new URL(env.AUTH_BASE_URL);
  if (
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    return null;
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    url.protocol !== "https:" &&
    !(loopback && process.env.NODE_ENV === "development")
  )
    return null;
  return {
    origin: url.origin,
    secret: env.AUTH_SECRET,
    clientId: env.GITHUB_CLIENT_ID,
    clientSecret: env.GITHUB_CLIENT_SECRET,
    ownerId: env.OWNER_GITHUB_ID,
  };
}

export function ownerAuth() {
  const settings = authSettings();
  if (!settings) return null;
  return (instance ??= createOwnerAuth(
    settings,
    privateDatabase(),
    privateStore(),
  ));
}

async function checkOwner(incoming: Headers) {
  if (!incoming.get("cookie")?.includes("better-auth.session_token"))
    return null;
  try {
    const settings = authSettings();
    const auth = ownerAuth();
    if (!settings || !auth) return null;
    const session = await auth.api.getSession({
      headers: incoming,
      query: { disableCookieCache: true, disableRefresh: true },
    });
    if (
      !session ||
      !(await authorizedUser(privateStore(), settings.ownerId, session.user.id))
    )
      return null;
    return { githubId: settings.ownerId };
  } catch {
    return null;
  }
}

const currentOwner = cache(async () => checkOwner(await headers()));

export function getOwner(requestHeaders?: Headers) {
  return requestHeaders ? checkOwner(requestHeaders) : currentOwner();
}

export function sameOrigin(origin: string | null) {
  return origin !== null && origin === authSettings()?.origin;
}
