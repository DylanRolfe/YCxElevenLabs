import { type EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { type NextRequest } from "next/server";
import { sessionClient } from "@/lib/session";

function safeNext(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/";
  return value;
}

function loginError(message: string): never {
  redirect(`/login?error=${encodeURIComponent(message)}`);
}

/** Finishes email confirmation. Accepts the PKCE code or a token hash. */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const next = safeNext(url.searchParams.get("next"));
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const code = url.searchParams.get("code");
  const supabase = await sessionClient();

  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (error) loginError(error.message);
    redirect(next);
  }

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      const confirmed = /code verifier|flow state|already/i.test(error.message);
      loginError(
        confirmed
          ? "Your email is confirmed. Sign in with your password."
          : error.message,
      );
    }
    redirect(next);
  }

  loginError("That confirmation link is missing its code. Sign in, or create the account again.");
}
