// Вход по одному паролю. Cookie хранит не пароль, а его подпись — её же проверяет middleware.
export const COOKIE = "sud";

export async function passToken(): Promise<string> {
  const { SITE_PASSWORD: p, SESSION_SECRET: s } = process.env;
  // Без ключей вход закрыт полностью: иначе подпись «undefined|undefined» была бы известна всем.
  if (!p || !s || s.length < 32) throw new Error("SITE_PASSWORD или SESSION_SECRET не заданы");
  const data = new TextEncoder().encode(`${process.env.SITE_PASSWORD}|${process.env.SESSION_SECRET}`);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}
