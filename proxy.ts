import type { NextRequest } from "next/server";
import { getNeonAuth } from "@/lib/neon/auth";

export function proxy(request: NextRequest) {
  return getNeonAuth().middleware({ loginUrl: "/signin" })(request);
}

export const config = {
  matcher: ["/dashboard/:path*", "/clients/:path*", "/projects/:path*", "/onboarding/:path*", "/expenses/:path*", "/payments/:path*", "/materials/:path*", "/reports/:path*", "/settings/:path*"],
};
