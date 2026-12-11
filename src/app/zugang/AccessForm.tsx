"use client";

import { useId, useState } from "react";
import { safeNext } from "@/lib/server/access";

/** Ziel nach dem Login aus ?weiter=… – nur eigene Pfade. */
function nextPath(): string {
  return safeNext(new URLSearchParams(window.location.search).get("weiter") ?? "/");
}

export function AccessForm() {
  const id = useId();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/zugang", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      if (res.ok) {
        window.location.assign(nextPath());
        return;
      }
      const body = (await res.json().catch(() => null)) as { message?: string } | null;
      setError(body?.message ?? "Code stimmt nicht.");
    } catch {
      setError("Der Server ist nicht erreichbar. Bitte Verbindung prüfen.");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="mt-5" noValidate>
      <label htmlFor={`${id}-code`} className="block text-sm font-semibold">
        Zugangscode
      </label>
      <input
        id={`${id}-code`}
        name="code"
        type="password"
        autoComplete="current-password"
        required
        value={code}
        onChange={(e) => setCode(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className="mt-1 min-h-11 w-full rounded-md border border-line-strong bg-bg px-3 text-base"
      />
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-2 rounded-md bg-bad-bg px-3 py-2 text-sm font-semibold text-bad">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy || !code}
        className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-md bg-accent px-4 text-sm font-semibold text-on-accent hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy ? "Wird geprüft …" : "Weiter"}
      </button>
    </form>
  );
}
