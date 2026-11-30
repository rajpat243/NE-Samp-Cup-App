import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { gateFor, isPublicPath, type MemberRole } from "@/lib/auth";
import { supabasePublicEnv } from "@/lib/supabase/env";

/**
 * Runs before every page: refreshes the Supabase session cookies, sends signed
 * out visitors to /login, keeps signed in members off /login, and enforces the
 * role gates for /admin, /scorekeeper and /referee.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { pathname } = request.nextUrl;
  const env = supabasePublicEnv();

  let userId: string | null = null;
  let supabase: ReturnType<typeof createServerClient> | null = null;

  if (env) {
    supabase = createServerClient(env.url, env.anonKey, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    });
    try {
      const { data } = await supabase.auth.getClaims();
      userId = typeof data?.claims?.sub === "string" ? data.claims.sub : null;
    } catch {
      // Supabase unreachable or a bad token: treat as signed out.
      userId = null;
    }
  }

  const redirect = (to: string) => {
    const r = NextResponse.redirect(new URL(to, request.url));
    // keep any refreshed session cookies
    response.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  };

  if (!userId) {
    return isPublicPath(pathname) ? response : redirect("/login");
  }
  if (pathname === "/login") return redirect("/home");

  const gate = gateFor(pathname);
  if (gate && supabase) {
    let role: MemberRole | null = null;
    try {
      const { data } = await supabase.from("profiles").select("role").eq("id", userId).maybeSingle();
      role = (data?.role as MemberRole | undefined) ?? null;
    } catch {
      role = null;
    }
    if (!role || !gate.roles.includes(role)) return redirect("/home");
  }

  return response;
}

export const config = {
  matcher: [
    // Everything except Next internals, icons, brand images and other static files
    "/((?!_next/static|_next/image|favicon.ico|icon.png|apple-icon.png|brand/|.*\\.(?:png|jpg|jpeg|webp|svg|gif|ico|txt|css|js|map|woff2?)$).*)",
  ],
};
