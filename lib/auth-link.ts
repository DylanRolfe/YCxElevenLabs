/** Message for a failed Supabase email redirect, or null when the URL has no auth error. */
export function confirmationError(params: {
  get(name: string): string | null;
}): string | null {
  const code = params.get("error_code");
  if (!code && !params.get("error")) return null;
  if (code === "otp_expired") {
    return "This confirmation link has expired. Sign in with your password, or enter your email and send a new link.";
  }
  return (
    params.get("error_description") ||
    "The email link could not be used. Sign in with your password."
  );
}
