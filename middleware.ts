import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, passToken } from "@/lib/auth";

export async function middleware(req: NextRequest) {
  if (req.cookies.get(COOKIE)?.value === (await passToken())) return NextResponse.next();
  if (req.nextUrl.pathname.startsWith("/api/")) return NextResponse.json({ error: "Нужно войти" }, { status: 401 });
  return NextResponse.redirect(new URL("/login", req.url));
}

export const config = { matcher: ["/((?!login|api/login|_next|favicon.ico).*)"] };
