"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { confirmationError } from "@/lib/auth-link";

/** Moves an expired email link to sign-in as soon as the page loads. */
export function AuthRedirect() {
  const router = useRouter();

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const message = confirmationError(query) ?? confirmationError(hash);
    if (!message) return;

    const signedIn = document.cookie.split(";").some((part) => {
      const name = part.trim().split("=")[0] ?? "";
      return name.startsWith("sb-") && name.endsWith("-auth-token");
    });

    if (signedIn) {
      window.history.replaceState(null, "", window.location.pathname);
      return;
    }

    if (window.location.pathname === "/login") {
      const url = new URL(window.location.href);
      url.hash = "";
      window.history.replaceState(null, "", `${url.pathname}${url.search}`);
      return;
    }

    router.replace(`/login?error=${encodeURIComponent(message)}`);
  }, [router]);

  return null;
}
