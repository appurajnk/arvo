import { NextResponse, type NextRequest } from "next/server";

/**
 * Sends visitors with no session cookie straight to the sign-in page, before any page starts
 * loading. This is only a shortcut: every page and action still checks the session and the
 * person's permissions on the server.
 */
export function middleware(req: NextRequest) {
  // Auth.js may split a large session cookie into numbered parts (".0", ".1"), so match by prefix.
  const signedIn = req.cookies.getAll().some((c) => /^(__Secure-)?authjs\.session-token(\.\d+)?$/.test(c.name));
  if (signedIn) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", req.url));
}

export const config = {
  matcher: ["/((?!api/|_next/|login|setup|pair|favicon.ico|robots.txt|.*\\.[a-zA-Z0-9]+$).*)"],
};
