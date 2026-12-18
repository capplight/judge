// Вход по одному паролю. Cookie хранит не пароль, а его подпись — её же проверяет middleware.
export const COOKIE = "sud";

export async function passToken(): Promise<string> {
  const data = new TextEncoder().encode(`${process.env.SITE_PASSWORD}|${process.env.SESSION_SECRET}`);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}
