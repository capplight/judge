import { NextResponse } from "next/server";
import { COOKIE, passToken } from "@/lib/auth";

export async function POST(req: Request) {
  const { password } = (await req.json().catch(() => ({}))) as { password?: string };
  if (!process.env.SITE_PASSWORD || password !== process.env.SITE_PASSWORD) {
    await new Promise((r) => setTimeout(r, 800)); // замедляем перебор паролей
    return NextResponse.json({ error: "Неверный пароль" }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, await passToken(), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 60 * 60 * 24 * 180, path: "/" });
  return res;
}
