"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { confirmationError } from "@/lib/auth-link";
import { login, resendConfirmation, signup } from "./actions";
import { Button, inputClass } from "@/components/ui";

function LoginForm() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [hashError, setHashError] = useState<string | null>(null);
  const error = useSearchParams().get("error") ?? hashError;
  const expired = Boolean(error?.includes("expired"));

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const message = confirmationError(hash);
    if (!message) return;
    setHashError(message);
    const url = new URL(window.location.href);
    url.hash = "";
    window.history.replaceState(null, "", `${url.pathname}${url.search}`);
  }, []);
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <h1 className="text-3xl font-medium tracking-tight">
        {mode === "login" ? "Sign in" : "Create an account"}
      </h1>
      <p className="mt-2 text-sm text-muted">
        Upload your company and product documents. The agent finds the leads and writes the emails. You only confirm what gets sent.
      </p>
      {error && <p className="mt-4 text-sm text-amber-800">{error}</p>}
      <form className="mt-6 space-y-3">
        <input
          className={inputClass}
          name="email"
          type="email"
          required
          placeholder="Email"
          aria-label="Email"
        />
        <input
          className={inputClass}
          name="password"
          type="password"
          required
          minLength={6}
          placeholder="Password"
          aria-label="Password"
        />
        <Button className="w-full" formAction={mode === "login" ? login : signup}>
          {mode === "login" ? "Sign in" : "Create account"}
        </Button>
        {expired && (
          <Button
            className="w-full"
            variant="secondary"
            formAction={resendConfirmation}
            formNoValidate
          >
            Send a new confirmation email
          </Button>
        )}
      </form>
      <button
        className="mt-4 text-sm text-muted underline"
        onClick={() => setMode(mode === "login" ? "signup" : "login")}
        type="button"
      >
        {mode === "login" ? "Need an account? Create one" : "Already have an account? Sign in"}
      </button>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="p-6 text-sm">Loading...</main>}>
      <LoginForm />
    </Suspense>
  );
}
