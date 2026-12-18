import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { NextResponse } from "next/server";
import { SYSTEM, TrialSchema, type Trial } from "@/lib/trial";

export const maxDuration = 60;

const client = new Anthropic();

export async function POST(req: Request) {
  const { text } = (await req.json().catch(() => ({}))) as { text?: string };
  const story = (text ?? "").trim();
  if (story.length < 5) return NextResponse.json({ error: "Опишите спор подробнее" }, { status: 400 });
  if (story.length > 1000) return NextResponse.json({ error: "Слишком длинно — до 1000 символов" }, { status: 400 });

  try {
    const response = await client.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 8000,
      system: SYSTEM,
      messages: [{ role: "user", content: `Суть спора:\n${story}` }],
      output_config: { effort: "low", format: zodOutputFormat(TrialSchema) },
    });
    if (response.stop_reason === "refusal") {
      return NextResponse.json({ error: "Суд отказался рассматривать это дело" }, { status: 422 });
    }
    const t = response.parsed_output;
    if (!t) return NextResponse.json({ error: "Суд запутался, попробуйте ещё раз" }, { status: 502 });
    if (!t.allowed) return NextResponse.json({ refused: t.reason || "Такие дела этот суд не рассматривает, балам." });
    if (t.turns.length < 3) return NextResponse.json({ error: "Суд запутался, попробуйте ещё раз" }, { status: 502 });
    const trial: Trial = { ...t, turns: t.turns.slice(0, 8), caseNumber: 10 + Math.floor(Math.random() * 90) };
    return NextResponse.json({ trial });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return NextResponse.json({ error: "Суд перегружен, подождите минуту" }, { status: 429 });
    if (e instanceof Anthropic.APIError) {
      console.error("anthropic", e.status, e.message);
      return NextResponse.json({ error: "Суд временно не работает" }, { status: 502 });
    }
    // Например, ответ не разобрался по схеме — тоже отвечаем JSON, а не голым 500.
    console.error("case", e);
    return NextResponse.json({ error: "Суд запутался, попробуйте ещё раз" }, { status: 502 });
  }
}
