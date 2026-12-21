"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { appUrl } from "@/lib/links";
import { sessionClient } from "@/lib/session";

async function credentials(formData: FormData) {
  return {
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
  };
}

export async function login(formData: FormData) {
  const supabase = await sessionClient();
  const { error } = await supabase.auth.signInWithPassword(await credentials(formData));
  if (error) redirect(`/login?error=${encodeURIComponent(error.message)}`);
  redirect("/");
}

export async function signup(formData: FormData) {
  const supabase = await sessionClient();
  const origin = (await headers()).get("origin") || appUrl();
  const emailRedirectTo = `${origin.replace(/\/+$/, "")}/auth/confirm`;
  const { data, error } = await supabase.auth.signUp({
    ...(await credentials(formData)),
    options: { emailRedirectTo },
  });
  if (error) redirect(`/login?error=${encodeURIComponent(error.message)}`);
  if (!data.session) {
    redirect("/login?error=Check%20your%20email%20to%20confirm%20the%20account%2C%20then%20sign%20in.");
  }
  redirect("/");
}

export async function resendConfirmation(formData: FormData) {
  const supabase = await sessionClient();
  const origin = (await headers()).get("origin") || appUrl();
  const email = String(formData.get("email") ?? "");
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: `${origin.replace(/\/+$/, "")}/auth/confirm` },
  });
  if (error) redirect(`/login?error=${encodeURIComponent(error.message)}`);
  redirect("/login?error=A%20new%20confirmation%20email%20is%20on%20the%20way.%20Open%20that%20link%2C%20not%20the%20old%20one.");
}
