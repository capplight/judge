"use client";

import { useRef, useState } from "react";
import type { Role, Trial } from "@/lib/trial";

const PEOPLE: Record<Role, { name: string; face: string; tag: string }> = {
  prosecutor: { name: "Прокурор", face: "🧔‍♂️", tag: "обвинение" },
  judge: { name: "Судья-апа", face: "👵", tag: "председатель" },
  defender: { name: "Адвокат", face: "👩‍💼", tag: "защита" },
};
const SEATS: Role[] = ["prosecutor", "judge", "defender"];

const EXAMPLES = [
  "Муж третий день не моет сковородку, говорит — отмокает",
  "Брат съел последний баурсак и говорит, что он был ничей",
  "Жена взяла мою зарядку и сказала, что она всегда была её",
  "Оба легли, никто не хочет вставать выключать свет",
];

const VERDICT = { guilty: "ВИНОВЕН", acquitted: "ОПРАВДАН", both: "ВИНОВНЫ ОБА" } as const;

type Phase = "input" | "thinking" | "voices" | "trial" | "verdict";

export default function Court() {
  const [story, setStory] = useState("");
  const [phase, setPhase] = useState<Phase>("input");
  const [trial, setTrial] = useState<Trial | null>(null);
  const [current, setCurrent] = useState(-1);
  const [shown, setShown] = useState(0);
  const [error, setError] = useState("");
  const [bang, setBang] = useState(0); // счётчик ударов молотка — только для анимации
  const ctxRef = useRef<AudioContext | null>(null);
  const buffers = useRef<(AudioBuffer | null)[]>([]);
  const busy = useRef(false); // одно заседание за раз: двойной тап не запускает второе

  // Звук включаем прямо в обработчике нажатия, до любых await — иначе iOS его не разрешит.
  const unlockAudio = () => {
    // iPhone на беззвучном режиме глушит Web Audio; «playback» играет всё равно (Safari 16.4+).
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession) nav.audioSession.type = "playback";
    return ctx().resume();
  };

  const ctx = () => (ctxRef.current ??= new AudioContext());

  const play = (buf: AudioBuffer) =>
    new Promise<void>((resolve) => {
      const s = ctx().createBufferSource();
      s.buffer = buf;
      s.connect(ctx().destination);
      // Запасной таймер: если iOS приостановит звук (звонок, блокировка), onended может не прийти.
      const fallback = setTimeout(resolve, buf.duration * 1000 + 1500);
      s.onended = () => {
        clearTimeout(fallback);
        resolve();
      };
      s.start();
    });

  // Стук молотка: глухой удар + короткий щелчок, синтез без файлов.
  const gavel = async (times = 3) => {
    const c = ctx();
    for (let i = 0; i < times; i++) {
      const t = c.currentTime;
      setBang((b) => b + 1);
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.frequency.setValueAtTime(140, t);
      osc.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      g.gain.setValueAtTime(1, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(g).connect(c.destination);
      osc.start(t);
      osc.stop(t + 0.2);
      const noise = c.createBuffer(1, c.sampleRate * 0.03, c.sampleRate);
      noise.getChannelData(0).forEach((_, j, a) => (a[j] = (Math.random() * 2 - 1) * (1 - j / a.length)));
      const n = c.createBufferSource();
      const ng = c.createGain();
      ng.gain.value = 0.5;
      n.buffer = noise;
      n.connect(ng).connect(c.destination);
      n.start(t);
      await new Promise((r) => setTimeout(r, 260));
    }
  };

  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  const perform = async (t: Trial) => {
    setPhase("trial");
    setCurrent(-1);
    await gavel(3);
    await wait(1300); // успеть прочитать «Встать, суд идёт!»
    for (let i = 0; i < t.turns.length; i++) {
      const text = t.turns[i].text;
      const buf = buffers.current[i];
      const duration = buf ? buf.duration * 1000 : text.length * 60;
      setCurrent(i);
      setShown(0);
      const step = Math.max(12, (duration * 0.9) / text.length);
      let k = 0;
      const timer = setInterval(() => setShown(++k), step);
      try {
        await (buf ? play(buf) : wait(duration));
      } finally {
        clearInterval(timer);
      }
      setShown(text.length);
      await wait(350);
    }
    await wait(300);
    await gavel(3);
    await wait(600);
    setPhase("verdict");
  };

  const replay = async (t: Trial) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await unlockAudio();
      await perform(t);
    } finally {
      busy.current = false;
    }
  };

  const start = async () => {
    if (busy.current) return;
    busy.current = true;
    setError("");
    setPhase("thinking");
    try {
      await unlockAudio();
      const r = await fetch("/api/case", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: story }) });
      const data = await r.json().catch(() => ({ error: "Суд не ответил, попробуйте ещё раз" }));
      if (r.status === 401) return void (location.href = "/login");
      if (!r.ok) throw new Error(data.error ?? "Ошибка");
      if (data.refused) {
        setError(data.refused);
        setPhase("input");
        return;
      }
      const t: Trial = data.trial;
      setTrial(t);
      setPhase("voices");
      buffers.current = await Promise.all(
        t.turns.map(async (turn) => {
          try {
            const a = await fetch("/api/tts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(turn) });
            if (!a.ok) return null;
            return await ctx().decodeAudioData(await a.arrayBuffer());
          } catch {
            return null;
          }
        }),
      );
      await perform(t);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка");
      setPhase("input");
    } finally {
      busy.current = false;
    }
  };

  const again = () => {
    setPhase("input");
    setTrial(null);
    setCurrent(-1);
  };

  const speaker = trial && current >= 0 ? trial.turns[current]?.role : null;
  const turn = trial && current >= 0 ? trial.turns[current] : null;
  const history = trial && current > 0 ? trial.turns.slice(Math.max(0, current - 2), current) : [];

  if (phase === "input" || phase === "thinking") {
    return (
      <main className="wrap entry">
        <header className="head">
          <div className="emblem small">⚖️</div>
          <h1 className="title">Суд агентов</h1>
          <p className="sub">Опишите спор — три ИИ-агента разберутся</p>
        </header>
        <textarea
          className="story"
          value={story}
          onChange={(e) => setStory(e.target.value)}
          placeholder="Например: муж третий день не моет сковородку…"
          maxLength={1000}
          disabled={phase === "thinking"}
        />
        <div className="chips">
          {EXAMPLES.map((x) => (
            <button key={x} className="chip" onClick={() => setStory(x)} disabled={phase === "thinking"}>
              {x}
            </button>
          ))}
        </div>
        {error && <div className="err">{error}</div>}
        <button className="btn big" onClick={start} disabled={phase === "thinking" || story.trim().length < 5}>
          {phase === "thinking" ? "Суд изучает материалы дела…" : "Начать заседание"}
        </button>
      </main>
    );
  }

  const opening = phase === "voices" || (phase === "trial" && current < 0);

  return (
    <main className={`court ${bang % 2 ? "hitA" : "hitB"}${bang ? "" : " still"}`}>
      {bang > 0 && <div className="flash" key={bang} aria-hidden />}

      {opening && (
        <div className={`card ${phase === "voices" ? "pre" : "rise"}`}>
          <div className="cardCase">ДЕЛО №{trial?.caseNumber}</div>
          <div className="cardTitle">«{trial?.caseTitle}»</div>
          {phase === "voices" ? (
            <div className="cardWait">Секретарь зовёт участников<span className="dots" /></div>
          ) : (
            <div className="cardCall">
              <span>Встать,</span>
              <span>суд идёт!</span>
            </div>
          )}
          <div className="gavel" aria-hidden>🔨</div>
        </div>
      )}

      {!opening && trial && (
        <div className="stageWrap">
          <header className="case">
            <div className="caseNo">ДЕЛО №{trial.caseNumber}</div>
            <div className="caseTitle">{trial.caseTitle}</div>
          </header>

          <section className={`bench${phase === "verdict" ? " done" : ""}`}>
            {SEATS.map((r, i) => (
              <div key={r} className={`seat ${r}${speaker === r ? " speaking" : ""}`} style={{ animationDelay: `${i * 90}ms` }}>
                <div className="face">{PEOPLE[r].face}</div>
                <div className="name">{PEOPLE[r].name}</div>
                <div className="bars" aria-hidden><i /><i /><i /></div>
              </div>
            ))}
          </section>

          {phase !== "verdict" && turn && (
            <section className="stage">
              <div className="history">
                {history.map((h, i) => (
                  <div key={current - history.length + i} className={`past ${h.role}`}>
                    <b>{PEOPLE[h.role].name}:</b> {h.text}
                  </div>
                ))}
              </div>
              <div className={`bubble ${turn.role}`} key={current}>
                <div className="who">
                  <span className="whoFace">{PEOPLE[turn.role].face}</span>
                  {PEOPLE[turn.role].name}
                  <span className="whoTag">{PEOPLE[turn.role].tag}</span>
                </div>
                <div className="say">
                  {turn.text.slice(0, shown)}
                  {shown < turn.text.length && <span className="caret" aria-hidden />}
                  <span className="ghost" aria-hidden>{turn.text.slice(shown)}</span>
                </div>
              </div>
            </section>
          )}

          {phase === "verdict" && (
            <section className="verdict">
              <div className="verdictLabel">Суд постановил</div>
              <div className="stampBox">
                <div className="shock" aria-hidden />
                <div className={`stamp ${trial.verdict}`}>{VERDICT[trial.verdict]}</div>
              </div>
              <div className="sentenceCard">
                <div className="sentenceLabel">Приговор</div>
                <div className="sentence">{trial.sentence}</div>
              </div>
              <div className="row">
                <button className="btn ghost" onClick={() => replay(trial)}>Повторить</button>
                <button className="btn" onClick={again}>Новое дело</button>
              </div>
            </section>
          )}
        </div>
      )}
    </main>
  );
}
