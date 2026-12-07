import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

import { hasSupabaseEnv, supabaseEnv } from "./env";

/**
 * Refreshes the Supabase session cookie on every matched request and
 * redirects signed-out visitors from every /admin page to the login.
 */
export async function updateSession(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isLogin = pathname === "/admin/login";
  const isCrm = pathname.startsWith("/admin") && !isLogin;

  if (!hasSupabaseEnv) {
    // Without keys nobody can sign in, so keep the CRM locked.
    if (isCrm) return redirectTo(request, "/admin/login");
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });
  const { url, key } = supabaseEnv();

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  // Do not run code between createServerClient and getClaims().
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims);

  if (isCrm && !signedIn) return redirectTo(request, "/admin/login", response);
  if (isLogin && signedIn) return redirectTo(request, "/admin", response);

  return response;
}

function redirectTo(request: NextRequest, path: string, from?: NextResponse) {
  const target = request.nextUrl.clone();
  target.pathname = path;
  target.search = "";
  const redirect = NextResponse.redirect(target);
  // Keep any refreshed auth cookies.
  from?.cookies.getAll().forEach((c) => redirect.cookies.set(c));
  return redirect;
}
