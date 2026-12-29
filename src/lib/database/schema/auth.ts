import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  pgTable,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

export const authorizedOwner = pgTable(
  "authorized_owner",
  {
    githubId: text("github_id").primaryKey(),
    singleton: boolean().notNull().default(true).unique(),
    enabled: boolean().notNull().default(true),
  },
  (table) => [
    check("authorized_owner_one_seat", sql`${table.singleton} = true`),
    check(
      "authorized_owner_github_id",
      sql`${table.githubId} ~ '^[1-9][0-9]{0,19}$'`,
    ),
  ],
);

export const authUser = pgTable("auth_user", {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean("email_verified").notNull(),
  image: text(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
});

export const authAccount = pgTable(
  "auth_account",
  {
    id: text().primaryKey(),
    accountId: text("account_id")
      .notNull()
      .references(() => authorizedOwner.githubId),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    scope: text(),
    password: text(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    unique("auth_account_github_identity").on(
      table.providerId,
      table.accountId,
    ),
    index("auth_account_user_idx").on(table.userId),
    check("auth_account_github_only", sql`${table.providerId} = 'github'`),
    check(
      "auth_account_no_credentials",
      sql`${table.accessToken} is null and ${table.refreshToken} is null and ${table.idToken} is null and ${table.password} is null`,
    ),
  ],
);

export const authSession = pgTable(
  "auth_session",
  {
    id: text().primaryKey(),
    token: text().notNull().unique(),
    userId: text("user_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("auth_session_user_idx").on(table.userId),
    index("auth_session_expiry_idx").on(table.expiresAt),
  ],
);

export const authVerification = pgTable(
  "auth_verification",
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("auth_verification_identifier_idx").on(table.identifier)],
);
