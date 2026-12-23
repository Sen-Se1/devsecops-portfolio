/**
 * proxy.ts – Next.js 16 Proxy (replaces middleware.ts)
 *
 * Protects /projects/* and /admin/* routes by checking for a valid
 * next-auth session JWT cookie. Unauthenticated requests are redirected
 * to /auth/signin with the original URL as callbackUrl.
 */
import { getToken } from "next-auth/jwt";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  });

  if (!token) {
    const signInUrl = request.nextUrl.clone();
    signInUrl.pathname = "/auth/signin";
    signInUrl.search = "";
    // request.url can contain the internal bind address (0.0.0.0:3000) behind
    // Traefik; build an absolute browser-facing callback from NEXTAUTH_URL.
    const baseUrl = process.env.NEXTAUTH_URL || request.nextUrl.origin;
    const callbackUrl = new URL(
      request.nextUrl.pathname + request.nextUrl.search,
      baseUrl,
    ).toString();
    signInUrl.searchParams.set("callbackUrl", callbackUrl);
    return NextResponse.redirect(signInUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/projects/:path*"],
};
