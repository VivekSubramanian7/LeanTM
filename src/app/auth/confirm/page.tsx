"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

function safeNextPath(next: string | null): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) {
    return "/accept-invite";
  }
  return next;
}

function AuthConfirmInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [message, setMessage] = useState("Opening your invitation…");

  useEffect(() => {
    let cancelled = false;

    async function complete() {
      const next = safeNextPath(searchParams.get("next"));
      const supabase = createClient();

      const token_hash = searchParams.get("token_hash");
      const type = searchParams.get("type");
      const code = searchParams.get("code");

      if (token_hash && type) {
        const { error } = await supabase.auth.verifyOtp({
          token_hash,
          type: type as "invite" | "email" | "recovery" | "signup" | "magiclink" | "email_change",
        });
        if (cancelled) return;
        if (error) {
          setMessage("This invite link is invalid or expired. Ask your admin to resend it.");
          return;
        }
        router.replace(next);
        return;
      }

      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (cancelled) return;
        if (error) {
          setMessage("This invite link is invalid or expired. Ask your admin to resend it.");
          return;
        }
        router.replace(next);
        return;
      }

      const hash = new URLSearchParams(
        typeof window !== "undefined" ? window.location.hash.replace(/^#/, "") : ""
      );
      const access_token = hash.get("access_token");
      const refresh_token = hash.get("refresh_token");

      if (access_token && refresh_token) {
        const { error } = await supabase.auth.setSession({
          access_token,
          refresh_token,
        });
        if (cancelled) return;
        if (error) {
          setMessage("Could not open your invitation. Try the link from your email again.");
          return;
        }
        router.replace(next);
        return;
      }

      // No auth payload — still send them to accept-invite if we have a token in next.
      router.replace(next);
    }

    void complete();
    return () => {
      cancelled = true;
    };
  }, [router, searchParams]);

  return (
    <p className="text-center text-sm text-muted-foreground">{message}</p>
  );
}

export default function AuthConfirmPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
      <div className="w-full max-w-sm">
        <Suspense
          fallback={
            <p className="text-center text-sm text-muted-foreground">
              Opening your invitation…
            </p>
          }
        >
          <AuthConfirmInner />
        </Suspense>
      </div>
    </div>
  );
}
