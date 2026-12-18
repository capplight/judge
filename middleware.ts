import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, passToken } from "@/lib/auth";

export async function middleware(req: NextRequest) {
  let token: string;
  try {
    token = await passToken();
  } catch {
    return new NextResponse("Сайт не настроен", { status: 503 });
  }
  if (req.cookies.get(COOKIE)?.value === token) return NextResponse.next();
  if (req.nextUrl.pathname.startsWith("/api/")) return NextResponse.json({ error: "Нужно войти" }, { status: 401 });
  return NextResponse.redirect(new URL("/login", req.url));
}

export const config = { matcher: ["/((?!login|api/login|_next|favicon.ico).*)"] };
