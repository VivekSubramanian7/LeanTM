import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

function safeNextPath(next: string | null): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) {
    return "/accept-invite";
  }
  return next;
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const token_hash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = safeNextPath(searchParams.get("next"));

  const supabase = await createClient();

  if (token_hash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash });
    if (error) {
      const fail = new URL("/accept-invite", origin);
      fail.searchParams.set("error", "invite_link_expired");
      const tokenMatch = next.match(/[?&]token=([^&]+)/);
      if (tokenMatch?.[1]) fail.searchParams.set("token", tokenMatch[1]);
      return NextResponse.redirect(fail);
    }
    return NextResponse.redirect(new URL(next, origin));
  }

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      const fail = new URL("/accept-invite", origin);
      fail.searchParams.set("error", "invite_link_expired");
      const tokenMatch = next.match(/[?&]token=([^&]+)/);
      if (tokenMatch?.[1]) fail.searchParams.set("token", tokenMatch[1]);
      return NextResponse.redirect(fail);
    }
    return NextResponse.redirect(new URL(next, origin));
  }

  // No query tokens: may be an implicit-flow redirect with hash fragments.
  // Hand off to the client confirm page which can read the hash.
  const confirm = new URL("/auth/confirm", origin);
  confirm.searchParams.set("next", next);
  return NextResponse.redirect(confirm);
}
