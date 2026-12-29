import { betterAuth, type BetterAuthOptions } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { github } from "better-auth/social-providers";
import {
  authAccount,
  authSession,
  authUser,
  authVerification,
} from "@/lib/database/schema";
import type { CatalogSqlReader } from "@/features/catalog/model/sql-reader";
import { githubIdentity, ownerEnabled } from "./owner";

type GithubOptions = Parameters<typeof github>[0];
type Profile = NonNullable<
  Awaited<ReturnType<NonNullable<GithubOptions["getUserInfo"]>>>
>["data"];
type AuthDatabase = Parameters<typeof drizzleAdapter>[0];

export function createOwnerAuth(
  settings: {
    origin: string;
    secret: string;
    clientId: string;
    clientSecret: string;
    ownerId: string;
  },
  database: AuthDatabase,
  reader: CatalogSqlReader,
  request: typeof fetch = fetch,
) {
  const { origin, ownerId, secret, clientId, clientSecret } = settings;
  const credentials = {
    accessToken: null,
    refreshToken: null,
    idToken: null,
    accessTokenExpiresAt: null,
    refreshTokenExpiresAt: null,
    scope: null,
    password: null,
  };
  const options = {
    appName: "RigPilot AI",
    baseURL: origin,
    secret,
    trustedOrigins: [origin],
    database: drizzleAdapter(database, {
      provider: "pg",
      schema: {
        user: authUser,
        account: authAccount,
        session: authSession,
        verification: authVerification,
      },
      transaction: true,
    }),
    socialProviders: {
      github: {
        clientId,
        clientSecret,
        disableDefaultScope: true,
        disableIdTokenSignIn: true,
        async getUserInfo(token) {
          if (!token.accessToken) return null;
          const response = await request("https://api.github.com/user", {
            headers: {
              Authorization: `Bearer ${token.accessToken}`,
              Accept: "application/vnd.github+json",
              "User-Agent": "RigPilot AI",
            },
            cache: "no-store",
            redirect: "error",
            signal: AbortSignal.timeout(5000),
          }).catch(() => null);
          if (!response?.ok) return null;
          const profile = githubIdentity(
            await response.json().catch(() => null),
            ownerId,
          );
          if (!profile || !(await ownerEnabled(reader, ownerId))) return null;
          return {
            user: {
              name: "RigPilot owner",
              email: `${ownerId}@owner.rigpilot.invalid`,
              emailVerified: false,
            },
            data: profile as unknown as Profile,
          };
        },
      },
    },
    session: {
      expiresIn: 8 * 60 * 60,
      disableSessionRefresh: true,
      cookieCache: { enabled: false },
    },
    account: {
      accountLinking: { enabled: false },
      updateAccountOnSignIn: false,
      storeStateStrategy: "cookie",
    },
    advanced: {
      useSecureCookies: origin.startsWith("https:"),
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", path: "/" },
      ipAddress: { disableIpTracking: true },
    },
    databaseHooks: {
      account: {
        create: {
          before: async (account) =>
            account.providerId === "github" && account.accountId === ownerId
              ? { data: { ...account, ...credentials } }
              : false,
        },
      },
      session: {
        create: {
          before: async (session) => ({
            data: { ...session, ipAddress: null, userAgent: null },
          }),
        },
      },
    },
    onAPIError: {
      errorURL: `${origin}/settings?signin=failed`,
      onError: () => {},
    },
    logger: { disabled: true },
  } satisfies BetterAuthOptions;
  return betterAuth(options);
}
