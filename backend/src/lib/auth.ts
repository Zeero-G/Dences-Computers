import { betterAuth } from "better-auth";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { database } from "./db.ts";
let instance: ReturnType<typeof configure> | undefined;
function configure() {
  const secret = process.env.BETTER_AUTH_SECRET;
  const baseURL = process.env.BETTER_AUTH_URL;
  if (!secret || secret.length < 32 || !baseURL)
    throw new Error(
      "Set BETTER_AUTH_SECRET (32+ characters) and BETTER_AUTH_URL",
    );
  return betterAuth({
    database: prismaAdapter(database(), { provider: "postgresql" }),
    secret,
    baseURL,
    trustedOrigins: [
      baseURL,
      ...(process.env.APP_ALLOWED_ORIGINS ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    ],
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 12,
    },
    user: {
      additionalFields: {
        role: { type: "string", defaultValue: "worker", input: false },
        shopId: { type: "string", required: false, input: false },
        disabled: { type: "boolean", defaultValue: false, input: false },
      },
    },
    session: {
      expiresIn: 60 * 60 * 12,
      updateAge: 60 * 60,
      cookieCache: { enabled: false },
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 30,
      customRules: { "/sign-in/email": { window: 60, max: 5 } },
    },
    advanced: {
      useSecureCookies: new URL(baseURL).protocol === "https:",
      ipAddress: {
        ipAddressHeaders:
          process.env.TRUST_PROXY === "true" ? ["x-forwarded-for"] : [],
      },
    },
  });
}
export function authentication() {
  return (instance ??= configure());
}
