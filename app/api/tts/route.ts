import { NextResponse } from "next/server";
import { ROLES, type Role } from "@/lib/trial";

// Голоса Azure MAI-Voice-2.1 (HD): живее старых Neural. У Lev и Masha есть эмоции (style).
const VOICE: Record<Role, { name: string; style?: string }> = {
  judge: { name: "ru-RU-Grant:MAI-Voice-2.1" },
  prosecutor: { name: "ru-RU-Lev:MAI-Voice-2.1", style: "excited" },
  defender: { name: "ru-RU-Masha:MAI-Voice-2.1", style: "friendlycheerful" },
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function POST(req: Request) {
  const { role, text } = (await req.json().catch(() => ({}))) as { role?: string; text?: string };
  if (!ROLES.includes(role as Role) || !text || text.length > 600) {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }
  const v = VOICE[role as Role];
  const body = v.style ? `<mstts:express-as style="${v.style}">${esc(text)}</mstts:express-as>` : esc(text);
  const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="https://www.w3.org/2001/mstts" xml:lang="ru-RU"><voice name="${v.name}">${body}</voice></speak>`;
  const r = await fetch(`https://${process.env.AZURE_SPEECH_REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: "POST",
    headers: {
      "Ocp-Apim-Subscription-Key": process.env.AZURE_SPEECH_KEY ?? "",
      "Content-Type": "application/ssml+xml",
      "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
      "User-Agent": "sud-agentov",
    },
    body: ssml,
  });
  if (!r.ok) {
    console.error("tts", r.status);
    return NextResponse.json({ error: "Голос не работает" }, { status: 502 });
  }
  const audio = await r.arrayBuffer();
  if (audio.byteLength === 0) return NextResponse.json({ error: "Пустой звук" }, { status: 502 });
  return new NextResponse(audio, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
}
