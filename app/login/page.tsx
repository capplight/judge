"use client";

import { useState } from "react";

export default function Login() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await fetch("/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password }) });
    if (r.ok) location.href = "/";
    else setError("Неверный пароль");
  };
  return (
    <main className="wrap center">
      <div className="emblem">⚖️</div>
      <h1 className="title">Суд агентов</h1>
      <form onSubmit={submit} className="form">
        <input type="password" placeholder="Пароль" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
        {error && <div className="err">{error}</div>}
        <button className="btn">Войти</button>
      </form>
    </main>
  );
}
