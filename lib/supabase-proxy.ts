import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { confirmationError } from "@/lib/auth-link";

const PUBLIC = [
  "/login",
  "/auth",
  "/talk",
  "/api/postcall",
  "/api/public-lead",
];

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return supabaseResponse;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );
        Object.entries(headers).forEach(([header, value]) =>
          supabaseResponse.headers.set(header, value),
        );
      },
    },
  });

  const path = request.nextUrl.pathname;
  const params = request.nextUrl.searchParams;
  // Confirmation emails land on the site root with ?code=. Exchange it before
  // the signed-out redirect drops the code.
  if ((params.has("code") || params.has("token_hash")) && path !== "/auth/confirm") {
    const target = request.nextUrl.clone();
    target.pathname = "/auth/confirm";
    const confirm = NextResponse.redirect(target);
    supabaseResponse.cookies.getAll().forEach((cookie) => confirm.cookies.set(cookie));
    return confirm;
  }

  const { data } = await supabase.auth.getClaims();
  const user = data?.claims;
  const failure = confirmationError(params);
  if (failure && path !== "/login") {
    const target = user
      ? request.nextUrl.clone()
      : new URL(`/login?error=${encodeURIComponent(failure)}`, request.url);
    if (user) target.search = "";
    const redirect = NextResponse.redirect(target);
    supabaseResponse.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  }
  const open = PUBLIC.some((prefix) => path.startsWith(prefix));
  if (!user && !open) {
    if (path.startsWith("/api")) {
      const denied = NextResponse.json({ error: "Sign in required." }, { status: 401 });
      supabaseResponse.cookies.getAll().forEach((cookie) => denied.cookies.set(cookie));
      return denied;
    }
    const redirect = NextResponse.redirect(new URL("/login", request.url));
    supabaseResponse.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  }
  return supabaseResponse;
}
