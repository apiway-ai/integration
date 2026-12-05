/**
 * A password for a self-hosted copy. On Apiway the platform signs people in before a request reaches the app
 * (APIWAY_ENV is set), so this steps aside. Elsewhere set APP_PASSWORD (and optionally APP_USER, default "admin")
 * and the browser asks for them. `npm run dev` without APP_PASSWORD is open (a laptop); a production copy without it
 * stays CLOSED and says to set it — a CRM put on the internet must never open to anyone who finds its address.
 * /public/* (request forms) and /webhooks/* stay open.
 */
import { NextResponse, type NextRequest } from "next/server";

import { basicAuthChallenge, basicAuthOk } from "@/lib/basic-auth";

export function proxy(request: NextRequest) {
  const password = process.env.APP_PASSWORD;
  if (process.env.APIWAY_ENV) return NextResponse.next();
  if (!password && process.env.NODE_ENV !== "production") return NextResponse.next();
  const { pathname } = request.nextUrl;
  // A server action can be called from any page by its id — an open page must not become a way in.
  const open = pathname.startsWith("/public/") || pathname.startsWith("/webhooks/");
  if (open && !request.headers.has("next-action")) return NextResponse.next();
  if (!password) return basicAuthChallenge("App", "Set APP_PASSWORD to open a self-hosted copy of this app.");
  if (basicAuthOk(request.headers.get("authorization"), process.env.APP_USER || "admin", password)) return NextResponse.next();
  return basicAuthChallenge("App", "Sign in to open this app.");
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|manifest.webmanifest).*)"] };
