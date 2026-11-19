import "server-only";

import { createNeonAuth } from "@neondatabase/auth/next/server";

let auth: ReturnType<typeof createNeonAuth> | undefined;

export function getNeonAuth() {
  const baseUrl = process.env.NEON_AUTH_BASE_URL;
  const secret = process.env.NEON_AUTH_COOKIE_SECRET;

  if (!baseUrl || !secret) {
    throw new Error("Neon Auth requires NEON_AUTH_BASE_URL and NEON_AUTH_COOKIE_SECRET.");
  }

  return (auth ??= createNeonAuth({ baseUrl, cookies: { secret } }));
}
