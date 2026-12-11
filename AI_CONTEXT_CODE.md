# AI_CONTEXT_CODE.md — Key Implementation Code

> Verifiable reference containing exact source code, file paths, and line numbers for the security-critical, financial, authorization, and UI components of Shadi Sutra.
> **Security Note:** In adherence to project security directives, environment variable *names* are referenced, but no secret credentials, API keys, passwords, tokens, or personal phone numbers/emails are contained herein.

---

## 1. Contact Form Action

**File:** `src/app/contact/actions.ts` (Lines 1–99)

```typescript
"use server";

import { enquirySchema } from "@/lib/validation";
import { createClient } from "@/lib/supabase/server";
import { headers } from "next/headers";
import { consumeRateLimit, rateLimitKey } from "@/lib/security/rate-limit";

export interface SubmitEnquiryResult {
  success: boolean;
  message: string;
  errors?: Record<string, string>;
}

export async function submitEnquiryAction(
  prevState: SubmitEnquiryResult | null,
  formData: FormData
): Promise<SubmitEnquiryResult> {
  // Extract values
  const rawData = {
    name: formData.get("name")?.toString() || "",
    phone: formData.get("phone")?.toString() || "",
    eventType: formData.get("eventType")?.toString() || "wedding",
    eventDate: formData.get("eventDate")?.toString() || "",
    message: formData.get("message")?.toString() || "",
    website_hp: formData.get("website_hp")?.toString() || "",
  };
  // 1. Honeypot check (bots fill this invisible field)
  if (rawData.website_hp && rawData.website_hp.length > 0) {
    // Silently pretend success to fool bots
    return {
      success: true,
      message: "Thank you. We've received your enquiry and will be in touch soon.",
    };
  }

  // 2. Validate with Zod
  const validation = enquirySchema.safeParse(rawData);
  if (!validation.success) {
    const errors: Record<string, string> = {};
    for (const issue of validation.error.issues) {
      const field = issue.path[0]?.toString() || "general";
      errors[field] = issue.message;
    }
    return {
      success: false,
      message: "Please correct the highlighted fields.",
      errors,
    };
  }

  try {
    const requestHeaders = await headers();
    const allowed = await consumeRateLimit(
      rateLimitKey(requestHeaders, "contact"),
      1,
      10
    );
    if (!allowed) {
      return {
        success: false,
        message: "Please wait a few seconds before submitting another enquiry.",
      };
    }

    const supabase = await createClient();
    const { error } = await supabase.from("enquiries").insert({
      name: validation.data.name,
      phone: validation.data.phone,
      event_type: validation.data.eventType,
      event_date: validation.data.eventDate || null,
      message: validation.data.message,
    });
    if (error) {
      console.error("[Contact] Enquiry insert failed.", {
        code: error.code,
        message: error.message,
      });
      return {
        success: false,
        message: "Something went wrong. Please try again or contact us by phone.",
      };
    }
  } catch (error) {
    console.error(
      "[Contact] Enquiry submission failed.",
      error instanceof Error ? error.message : "Unknown server error."
    );
    return {
      success: false,
      message: "Something went wrong. Please try again or contact us by phone.",
    };
  }

  return {
    success: true,
    message: "Thank you. We've received your enquiry and will be in touch soon.",
  };
}
```

---

## 2. Rate Limiting Engine (TypeScript & SQL)

### TypeScript Layer
**File:** `src/lib/security/rate-limit.ts` (Lines 1–41)

```typescript
import "server-only";

import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { createAdminClient } from "@/lib/supabase/admin";

export function rateLimitKey(
  requestHeaders: Headers,
  scope: string,
  identifier = ""
): string {
  const realIp = requestHeaders.get("x-real-ip")?.trim();
  const forwarded = requestHeaders.get("x-forwarded-for");
  const forwardedValues = forwarded?.split(",").map((value) => value.trim());
  const forwardedIp = forwardedValues?.[forwardedValues.length - 1];
  const candidate = realIp || forwardedIp || "";
  const ip = isIP(candidate) ? candidate : "unknown";
  return `${scope}:${ip}:${identifier}`;
}

export async function consumeRateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<boolean> {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) {
    throw new Error("Supabase service configuration is required for rate limiting.");
  }

  const keyHash = createHmac("sha256", serviceRoleKey)
    .update(key)
    .digest("base64url");
  const { data, error } = await createAdminClient().rpc("consume_rate_limit", {
    p_key_hash: keyHash,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) throw new Error(`Rate limit check failed: ${error.message}`);
  return data === true;
}
```

### PostgreSQL Stored Procedure
**File:** `supabase/migrations/009_fix_rate_limit_timestamp.sql` (Lines 1–57)

```sql
create or replace function public.consume_rate_limit(
  p_key_hash text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
set search_path = public
as $$
declare
  current_hits integer;
  v_now timestamptz := now();
begin
  if p_key_hash !~ '^[A-Za-z0-9_-]{43}$'
     or p_limit < 1
     or p_limit > 1000
     or p_window_seconds < 1
     or p_window_seconds > 86400 then
    raise exception 'Invalid rate limit parameters.'
      using errcode = '22023';
  end if;

  delete from public.event_share_rate_limits
  where updated_at < v_now - interval '1 day';

  insert into public.event_share_rate_limits (
    key_hash,
    window_started_at,
    hits,
    updated_at
  )
  values (p_key_hash, v_now, 1, v_now)
  on conflict (key_hash) do update
    set window_started_at = case
          when public.event_share_rate_limits.window_started_at
            <= v_now - make_interval(secs => p_window_seconds)
          then v_now
          else public.event_share_rate_limits.window_started_at
        end,
        hits = case
          when public.event_share_rate_limits.window_started_at
            <= v_now - make_interval(secs => p_window_seconds)
          then 1
          else public.event_share_rate_limits.hits + 1
        end,
        updated_at = v_now
  returning hits into current_hits;

  return current_hits <= p_limit;
end;
$$;

revoke all privileges on function public.consume_rate_limit(text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, integer, integer)
  to service_role;
```

---

## 3. Edge Proxy & Security Headers

**File:** `src/proxy.ts` (Lines 1–143)

```typescript
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

function buildCsp(nonce: string): string {
  const sources = ["'self'"];
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (supabaseUrl) {
    try {
      const origin = new URL(supabaseUrl).origin;
      if (origin.startsWith("https://")) {
        sources.push(origin, origin.replace(/^https:/, "wss:"));
      } else if (origin.startsWith("http://localhost")) {
        sources.push(origin, origin.replace(/^http:/, "ws:"));
      }
    } catch {
      // Invalid optional configuration adds no external source to the policy.
    }
  }

  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src ${sources.join(" ")}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  if (process.env.NODE_ENV === "production") {
    directives.push("upgrade-insecure-requests");
  }
  return directives.join("; ");
}

function isProductionDeployment(): boolean {
  if (process.env.NETLIFY === "true") {
    return process.env.SHADISUTRA_DEPLOY_CONTEXT === "production";
  }
  return process.env.NODE_ENV === "production";
}

function applySecurityHeaders(
  response: NextResponse,
  contentSecurityPolicy: string,
  pathname: string
): NextResponse {
  const privateRoute =
    pathname === "/login" ||
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/e" ||
    pathname.startsWith("/e/") ||
    pathname === "/c" ||
    pathname.startsWith("/c/") ||
    pathname === "/api/c" ||
    pathname.startsWith("/api/c/");
  response.headers.set("Content-Security-Policy", contentSecurityPolicy);
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  response.headers.set(
    "Referrer-Policy",
    privateRoute ? "no-referrer" : "strict-origin-when-cross-origin"
  );
  if (privateRoute) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    response.headers.set("Cache-Control", "no-store, max-age=0");
  }

  if (isProductionDeployment()) {
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=63072000; includeSubDomains; preload"
    );
  }
  return response;
}

export async function proxy(request: NextRequest) {
  const nonceBytes = crypto.getRandomValues(new Uint8Array(16));
  const nonce = btoa(String.fromCharCode(...nonceBytes));
  const contentSecurityPolicy = buildCsp(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", contentSecurityPolicy);
  let response = NextResponse.next({ request: { headers: requestHeaders } });
  const isAdminRoute = request.nextUrl.pathname.startsWith("/admin");
  const isAdminOrLoginRoute = isAdminRoute || request.nextUrl.pathname === "/login";
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!isAdminOrLoginRoute) {
    return applySecurityHeaders(
      response,
      contentSecurityPolicy,
      request.nextUrl.pathname
    );
  }
  if (!supabaseUrl || !supabaseAnonKey) {
    response = isAdminRoute
      ? NextResponse.redirect(new URL("/login", request.url))
      : response;
    return applySecurityHeaders(
      response,
      contentSecurityPolicy,
      request.nextUrl.pathname
    );
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        requestHeaders.set("cookie", request.cookies.toString());
        response = NextResponse.next({ request: { headers: requestHeaders } });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const { error } = await supabase.auth.getUser();
  if (error && isAdminRoute) {
    response = NextResponse.redirect(new URL("/login", request.url));
  }

  return applySecurityHeaders(
    response,
    contentSecurityPolicy,
    request.nextUrl.pathname
  );
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
```

---

## 4. Admin Session & MFA Verification Guard

**File:** `src/lib/auth/verify-admin.ts` (Lines 1–33)

```typescript
import "server-only";
import { createClient } from "@/lib/supabase/server";

export async function verifyAdminCaller(): Promise<{ id: string; email?: string; role: "admin" }> {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError) throw new Error(`Could not verify administrator session: ${userError.message}`);
  if (!user) throw new Error("Unauthorized: Active administrator session required.");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role,access_enabled")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) throw new Error(`Could not verify administrator profile: ${profileError.message}`);
  if (!profile || profile.role !== "admin" || !profile.access_enabled) {
    throw new Error("Unauthorized: Active administrator session required.");
  }

  const { data: assurance, error: assuranceError } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assuranceError) {
    throw new Error(`Could not verify administrator MFA: ${assuranceError.message}`);
  }
  if (assurance.currentLevel !== "aal2") {
    throw new Error("Unauthorized: Administrator MFA verification is required.");
  }

  return { id: user.id, email: user.email ?? undefined, role: "admin" };
}
```

---

## 5. Admin Authentication & TOTP MFA Actions

**File:** `src/app/login/actions.ts` (Lines 1–146)

```typescript
"use server";

import "server-only";
import QRCode from "qrcode";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { loginSchema } from "@/lib/auth/schemas";
import { sanitizeUsername, usernameToEmail } from "@/lib/auth/synthetic-email";
import { consumeRateLimit, rateLimitKey } from "@/lib/security/rate-limit";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

const INVALID_LOGIN = "Invalid username or password";

export interface LoginActionResult {
  error?: string;
  requiresMfa?: boolean;
  requiresEnrollment?: boolean;
  factorId?: string;
  qrCode?: string;
}

export async function loginAction(
  _previousState: LoginActionResult | null,
  formData: FormData
): Promise<LoginActionResult> {
  const parsed = loginSchema.safeParse({
    username: formData.get("username"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: INVALID_LOGIN };

  if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { error: INVALID_LOGIN };
  }

  const username = sanitizeUsername(parsed.data.username);
  const requestHeaders = await headers();
  const allowed = await consumeRateLimit(
    rateLimitKey(requestHeaders, "admin-login", username),
    5,
    300
  );
  if (!allowed) return { error: INVALID_LOGIN };

  const supabase = await createClient();
  const { data: authData, error: authError } =
    await supabase.auth.signInWithPassword({
      email: usernameToEmail(username),
      password: parsed.data.password,
    });

  if (authError || !authData.user) return { error: INVALID_LOGIN };

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role,access_enabled")
    .eq("id", authData.user.id)
    .maybeSingle();
  if (
    profileError ||
    profile?.role !== "admin" ||
    !profile.access_enabled
  ) {
    await supabase.auth.signOut();
    return { error: INVALID_LOGIN };
  }

  const { data: assurance, error: assuranceError } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assuranceError) {
    await supabase.auth.signOut();
    return { error: INVALID_LOGIN };
  }
  if (assurance.currentLevel === "aal2") redirect("/admin");

  const { data: factors, error: factorsError } =
    await supabase.auth.mfa.listFactors();
  if (factorsError) {
    await supabase.auth.signOut();
    return { error: INVALID_LOGIN };
  }

  const verifiedFactor = factors.totp.find((factor) => factor.status === "verified");
  if (verifiedFactor) {
    return { requiresMfa: true, factorId: verifiedFactor.id };
  }

  const { data: enrollment, error: enrollmentError } =
    await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "Shadi Sutra Admin",
    });
  if (enrollmentError || enrollment.type !== "totp") {
    await supabase.auth.signOut();
    return { error: INVALID_LOGIN };
  }

  const qrCode = await QRCode.toDataURL(enrollment.totp.uri, {
    errorCorrectionLevel: "H",
    margin: 2,
  });
  return {
    requiresEnrollment: true,
    factorId: enrollment.id,
    qrCode,
  };
}

export async function verifyMfaAction(
  factorId: string,
  code: string
): Promise<LoginActionResult> {
  const parsed = z
    .object({
      factorId: z.string().uuid(),
      code: z.string().regex(/^\d{6}$/),
    })
    .safeParse({ factorId, code });
  if (!parsed.success) {
    return { error: "Invalid authenticator code" };
  }

  const requestHeaders = await headers();
  const allowed = await consumeRateLimit(
    rateLimitKey(requestHeaders, "admin-mfa", parsed.data.factorId),
    5,
    300
  );
  if (!allowed) return { error: "Invalid authenticator code" };

  const supabase = await createClient();
  const { data: challenge, error: challengeError } =
    await supabase.auth.mfa.challenge({ factorId: parsed.data.factorId });
  if (challengeError) return { error: "Invalid authenticator code" };

  const { error: verifyError } = await supabase.auth.mfa.verify({
    factorId: parsed.data.factorId,
    challengeId: challenge.id,
    code: parsed.data.code,
  });
  if (verifyError) return { error: "Invalid authenticator code" };

  redirect("/admin");
}
```

---

## 6. Admin Layout Route Protection

**File:** `src/app/admin/layout.tsx` (Lines 1–58)

```typescript
import type { Metadata } from "next";
import { redirect } from 'next/navigation';
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isAdminClientConfigured } from "@/lib/supabase/admin";
import { AdminNav } from '@/components/admin/AdminNav';

export const metadata: Metadata = {
  title: 'Admin Console — Shadi Sutra',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!isSupabaseConfigured() || !isAdminClientConfigured()) {
    redirect("/login");
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError || !user) redirect("/login");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role,access_enabled")
    .eq("id", user.id)
    .maybeSingle();
  if (
    profileError ||
    profile?.role !== "admin" ||
    !profile.access_enabled
  ) {
    redirect("/login");
  }

  const { data: assurance, error: assuranceError } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assuranceError || assurance.currentLevel !== "aal2") redirect("/login");

  return (
    <div id="admin-shell" className="min-h-screen bg-bg">
      <a href="#main-content" className="skip-to-content">
        Skip to content
      </a>
      <AdminNav />
      <main id="main-content" className="min-h-screen flex-1 px-4 pb-[calc(9rem+var(--safe-bottom))] pt-[calc(5rem+var(--safe-top))] sm:px-6 md:ml-16 md:px-8 md:pb-10 md:pt-20 lg:ml-60 lg:px-10">
        <div className="mx-auto w-full max-w-7xl">
          {children}
        </div>
      </main>
    </div>
  );
}
```

---

## 7. Service-Role Supabase Client

**File:** `src/lib/supabase/admin.ts` (Lines 1–35)

```typescript
import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";

export function isAdminClientConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

/**
 * Server-only Supabase client using SUPABASE_SERVICE_ROLE_KEY.
 *
 * CRITICAL SECURITY RULE:
 * This module MUST NEVER be imported into client components or client-facing bundles.
 * The `import "server-only";` directive above guarantees that Next.js will refuse
 * to compile any client module that attempts to import this file.
 */
export function createAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "[Supabase Admin] NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be defined in your server environment."
    );
  }

  return createClient<Database>(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
```

---

## 8. Share-Link Management Actions (Guest & Client)

### Guest Link Action
**File:** `src/lib/events/share-actions.ts` (Lines 48–114)

```typescript
export async function generateEventShareLink(
  eventId: string,
  expiresAt: string
): Promise<
  | { success: true; token: string; expiresAt: string }
  | { success: false; error: string }
> {
  const parsed = z
    .object({ eventId: eventIdSchema, expiresAt: expirationSchema })
    .safeParse({ eventId, expiresAt });
  if (!parsed.success) {
    return { success: false, error: "Choose a valid future expiration date." };
  }

  await verifyAdminCaller();
  const supabase = await createClient();
  const { error: revokeError } = await supabase
    .from("event_share_links")
    .update({ revoked_at: new Date().toISOString() })
    .eq("event_id", parsed.data.eventId)
    .is("revoked_at", null);
  if (revokeError) {
    return { success: false, error: "Could not replace the current share link." };
  }

  const token = randomBytes(24).toString("base64url");
  const { error: insertError } = await supabase.from("event_share_links").insert({
    event_id: parsed.data.eventId,
    token,
    expires_at: parsed.data.expiresAt,
  });
  if (insertError) {
    return { success: false, error: "Could not create the event share link." };
  }

  revalidatePath(`/admin/events/${parsed.data.eventId}`);
  return {
    success: true,
    token,
    expiresAt: parsed.data.expiresAt,
  };
}
```

### Client Link Action
**File:** `src/lib/events/client-share-actions.ts` (Lines 49–106)

```typescript
export async function generateEventClientLink(
  eventId: string,
  expiresAt: string,
  pin: string
): Promise<
  | { success: true; token: string; expiresAt: string; hasPin: boolean }
  | { success: false; error: string }
> {
  await verifyAdminCaller();
  const parsed = z
    .object({ eventId: eventIdSchema, expiresAt: expirationSchema, pin: pinSchema })
    .safeParse({ eventId, expiresAt, pin });
  if (!parsed.success) {
    return { success: false, error: "Choose a future expiry and a 4-6 digit PIN, or leave it blank." };
  }
  const supabase = await createClient();
  const { data: current, error: currentError } = await supabase
    .from("event_client_links")
    .select("pin_hash")
    .eq("event_id", parsed.data.eventId)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (currentError) return { success: false, error: "Could not load the current client link." };
  const { error: revokeError } = await supabase
    .from("event_client_links")
    .update({ revoked_at: new Date().toISOString() })
    .eq("event_id", parsed.data.eventId)
    .is("revoked_at", null);
  if (revokeError) return { success: false, error: "Could not replace the client link." };

  const token = randomBytes(24).toString("base64url");
  const pinHash = parsed.data.pin
    ? await hashClientPin(parsed.data.pin)
    : current?.pin_hash ?? null;
  const { error } = await supabase.from("event_client_links").insert({
    event_id: parsed.data.eventId,
    token,
    pin_hash: pinHash,
    expires_at: parsed.data.expiresAt,
  });
  if (error) return { success: false, error: "Could not create the client link." };

  revalidatePath(`/admin/events/${parsed.data.eventId}`);
  return {
    success: true,
    token,
    expiresAt: parsed.data.expiresAt,
    hasPin: Boolean(pinHash),
  };
}
```

---

## 9. Guest Page Loader

**File:** `src/app/e/[token]/page.tsx` (Lines 66–112)

```typescript
export default async function SharedEventPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const [{ token }, requestHeaders] = await Promise.all([params, headers()]);
  const event = await getPublicSharedEvent(token, requestHeaders);
  if (!event) return <InvalidLink />;

  const mapUrl = event.venue
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.venue)}`
    : null;

  return (
    <>
      <a href="#main-content" className="skip-to-content">
        Skip to content
      </a>
      <main id="main-content" className="min-h-[100dvh] bg-bg text-ink">
        <header className="flex justify-end bg-brand px-5 pb-4 pt-6 sm:px-8">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-lime px-5 text-base font-semibold text-ink focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            Visit Shadi Sutra
          </Link>
        </header>

        <Section tone="red" className="invitation-stage px-4 pb-10 sm:px-6 sm:pb-14">
          <div className="invitation-card-shell mx-auto w-full max-w-3xl">
            <article
              data-tone-override="white"
              className="ticket-card invitation-card"
            >
              <CardFrame className="min-h-80 px-5 pb-10 pt-28 text-center sm:min-h-96 sm:px-16 sm:pt-32">
                <p className="text-sm font-semibold uppercase tracking-[0.16em] text-brand-strong">
                  Event invitation
                </p>
                <h1 className="mt-3 break-words font-heading text-[clamp(2.5rem,9vw,5rem)] font-semibold leading-[0.98] tracking-[-0.04em]">
                  {event.name}
                </h1>
                <div className="mt-5 space-y-1 font-display-serif text-base italic leading-relaxed text-ink-muted sm:text-lg">
                  <p>
                    <time dateTime={event.date}>{formatDate(event.date)}</time>
                  </p>
                  <p className="break-words">{event.venue}</p>
                </div>
              </CardFrame>
            </article>
          </div>
        </Section>
```

---

## 10. Client Page Loader & PIN Gate

**File:** `src/app/c/[token]/page.tsx` (Lines 102–142)

```typescript
export default async function ClientEventPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ invalid?: string }>;
}) {
  const [{ token }, query, cookieStore] = await Promise.all([params, searchParams, cookies()]);
  const link = await getActiveClientLink(token);
  if (!link) return <ClientGate token={token} pinRequired={false} invalid={true} />;

  const authenticated = hasValidClientSession(
    token,
    cookieStore.get(clientSessionCookieName(token))?.value,
    link.expires_at
  );
  if (!authenticated) {
    return <ClientGate token={token} pinRequired={Boolean(link.pin_hash)} invalid={query.invalid === "1"} />;
  }

  const view = await getClientShareView(link);
  if (!view) return <ClientGate token={token} pinRequired={false} invalid={true} />;

  return (
    <>
    <a href="#main-content" className="skip-to-content">
      Skip to content
    </a>
    <main id="main-content" className="min-h-[100dvh] bg-bg text-ink">
```

---

## 11. PIN Hashing & Session Cookie Validation

**File:** `src/lib/events/client-link-access.ts` (Lines 1–97)

```typescript
import "server-only";

import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const CLIENT_SESSION_SECONDS = 15 * 60;

function deriveKey(pin: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(pin, salt, 64, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

function secret(): string {
  const value = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!value) throw new Error("Client link signing is not configured.");
  return value;
}

function signingKey(): Buffer {
  return createHmac("sha256", secret()).update("client-link-cookie-v1").digest();
}

export async function hashClientPin(pin: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await deriveKey(pin, salt);
  return `scrypt$${salt.toString("base64url")}$${derived.toString("base64url")}`;
}

export async function verifyClientPin(pin: string, pinHash: string): Promise<boolean> {
  const match = /^scrypt\$([A-Za-z0-9_-]{22})\$([A-Za-z0-9_-]{86})$/.exec(pinHash);
  if (!match) return false;
  const salt = Buffer.from(match[1], "base64url");
  const expected = Buffer.from(match[2], "base64url");
  const actual = await deriveKey(pin, salt);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function clientSessionCookieName(token: string): string {
  return `client_link_${createHash("sha256").update(token).digest("hex").slice(0, 16)}`;
}

export function createClientSessionCookie(token: string, linkExpiresAt: string): {
  name: string;
  value: string;
  maxAge: number;
  path: string;
} {
  const maxAge = Math.min(
    CLIENT_SESSION_SECONDS,
    Math.floor((new Date(linkExpiresAt).getTime() - Date.now()) / 1000)
  );
  if (maxAge <= 0) throw new Error("Client link has expired.");
  const expires = Math.floor((Date.now() + maxAge * 1000) / 1000);
  const tokenHash = createHash("sha256").update(token).digest("base64url");
  const payload = `${expires}.${tokenHash}`;
  const signature = createHmac("sha256", signingKey()).update(payload).digest("base64url");
  return {
    name: clientSessionCookieName(token),
    value: `${payload}.${signature}`,
    maxAge,
    path: `/c/${token}`,
  };
}

export function hasValidClientSession(
  token: string,
  cookieValue: string | undefined,
  linkExpiresAt: string
): boolean {
  if (!cookieValue) return false;
  const match = /^(\d{10})\.([A-Za-z0-9_-]{43})\.([A-Za-z0-9_-]{43})$/.exec(cookieValue);
  if (!match) return false;
  const expires = Number(match[1]);
  const expiresAt = Math.floor(new Date(linkExpiresAt).getTime() / 1000);
  const now = Math.floor(Date.now() / 1000);
  if (expires <= now || expires > expiresAt || expires - now > CLIENT_SESSION_SECONDS) {
    return false;
  }
  const tokenHash = createHash("sha256").update(token).digest("base64url");
  if (tokenHash !== match[2]) return false;
  const payload = `${match[1]}.${match[2]}`;
  const expected = createHmac("sha256", signingKey()).update(payload).digest();
  const actual = Buffer.from(match[3], "base64url");
  return actual.length === expected.length && timingSafeEqual(expected, actual);
}

export { CLIENT_SESSION_SECONDS };
```

---

## 12. Financial Budget & Vendor Expense Calculations

### Client Budget Calculator
**File:** `src/lib/admin/budget-calculations.ts` (Lines 60–123)

```typescript
export function calculateEventBudget(
  agreedTotal: number,
  items: ItemCostSummary[],
  payments: PaymentRecord[]
): CalculatedEventBudget {
  const agreedPaise = Math.max(0, toPaise(agreedTotal));
  const totalPaidPaise = payments.reduce(
    (sum, payment) => sum + toPaise(Number(payment.amount)),
    0
  );
  const remainingPaise = Math.max(0, agreedPaise - totalPaidPaise);
  const percentagePaid =
    agreedPaise > 0
      ? Math.round((totalPaidPaise * 100) / agreedPaise)
      : 0;

  // Calculate vendor item costs breakdown
  const categoryBreakdown: Record<string, number> = {
    lighting: 0,
    flowers: 0,
    decor: 0,
    instruments: 0,
    other: 0,
  };

  let totalItemCostsPaise = 0;

  for (const it of items) {
    const costPaise = toPaise(Number(it.cost));
    totalItemCostsPaise += costPaise;
    const cat = it.category || "other";
    categoryBreakdown[cat] =
      fromPaise(toPaise(categoryBreakdown[cat]) + costPaise);
  }

  const totalItemCosts = fromPaise(totalItemCostsPaise);
  const safeAgreed = fromPaise(agreedPaise);
  const totalPaid = fromPaise(totalPaidPaise);

  return {
    agreedTotal: safeAgreed,
    totalPaid,
    remainingDue: fromPaise(remainingPaise),
    percentagePaid,
    isOverpaid: totalPaidPaise > agreedPaise,
    totalItemCosts,
    estimatedMargin: fromPaise(agreedPaise - totalItemCostsPaise),
    categoryBreakdown,
  };
}
```

### Admin Profit & Vendor Balance Calculator
**File:** `src/lib/admin/money-calculations.ts` (Lines 41–68)

```typescript
export function calculateEventMoney(
  agreedTotal: number,
  received: number,
  expenses: ExpenseMoneyRow[]
): EventMoneySummary {
  const byCategory = Object.fromEntries(
    categories.map((category) => [category, 0])
  ) as Record<ExpenseCategory, number>;
  let totalExpenses = 0;
  let paidToVendors = 0;

  for (const expense of expenses) {
    const total = expense.amount + expense.tax_amount;
    totalExpenses += total;
    paidToVendors += expense.amount_paid;
    byCategory[expense.category] += total;
  }

  return {
    agreedTotal,
    received,
    totalExpenses,
    paidToVendors,
    owedToVendors: totalExpenses - paidToVendors,
    profit: agreedTotal - totalExpenses,
    byCategory,
  };
}
```

---

## 13. Create Event Server Action

**File:** `src/lib/admin/event-actions.ts` (Lines 56–118)

```typescript
export async function createEventAction(formData: FormData) {
  try {
    await verifyAdminCaller();
    const parsed = z
      .object({
        name: z.string().trim().min(1).max(200),
        type: eventTypeSchema,
        date: functionDateSchema,
        venue: z.string().trim().min(1).max(500),
        clientName: z.string().trim().max(200),
        clientPhone: z.string().trim().max(40),
        budgetTotalPaise: z.number().int().nonnegative().max(999_999_999_999),
      })
      .safeParse({
        name: text(formData, "name"),
        type: text(formData, "type") || "wedding",
        date: text(formData, "date"),
        venue: text(formData, "venue"),
        clientName: text(formData, "client_name"),
        clientPhone: text(formData, "client_phone"),
        budgetTotalPaise: parseMoneyToPaise(text(formData, "budgetTotal") || "0"),
      });
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid event details." };
    }

    const supabase = await createClient();
    const { data: event, error: eventError } = await supabase
      .from("events")
      .insert({
        name: parsed.data.name,
        type: parsed.data.type,
        date: parsed.data.date,
        venue: parsed.data.venue,
        client_name: parsed.data.clientName || null,
        client_phone: parsed.data.clientPhone || null,
      })
      .select("id")
      .single();
    if (eventError) throw eventError;

    const { error: budgetError } = await supabase.from("budgets").insert({
      event_id: event.id,
      agreed_total: parsed.data.budgetTotalPaise / 100,
    });
    if (budgetError) {
      const { error: cleanupError } = await supabase
        .from("events")
        .delete()
        .eq("id", event.id);
      if (cleanupError) {
        throw new Error(`${budgetError.message}; event cleanup failed: ${cleanupError.message}`);
      }
      throw budgetError;
    }

    revalidatePath("/admin/events");
    revalidatePath("/admin");
    return { success: true, eventId: event.id };
  } catch (error: unknown) {
    return { success: false, error: errorMessage(error) };
  }
}
```

---

## 14. Guest Engine & Formula Injection Neutralization

**File:** `src/lib/guests/guest-engine.ts` (Lines 1–70)

```typescript
import ExcelJS from "exceljs";
import Papa from "papaparse";
import { z } from "zod";

export interface GuestRow {
  id?: string;
  name: string;
  party_size: number;
  phone?: string | null;
  rsvp: "pending" | "yes" | "no";
  table_no?: string | null;
  notes?: string | null;
}

export const MAX_GUEST_IMPORT_ROWS = 2000;

export const guestRowSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  party_size: z.coerce.number().int().min(1, "Party size must be at least 1").max(50, "Party size cannot exceed 50"),
  phone: z.string().trim().max(40).optional().nullable(),
  rsvp: z.enum(["pending", "yes", "no"]).default("pending"),
  table_no: z.string().trim().max(80).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
});

/**
 * Formula Injection Defense:
 * Neutralise spreadsheet formula injection by prefixing any cell starting
 * with '=', '+', '-', or '@' with a single quote.
 */
export function sanitizeSpreadsheetCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = String(value).trim();
  if (/^[=+\-@]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function parseGuestCSV(fileContent: string): {
  validRows: GuestRow[];
  errors: { row: number; message: string }[];
} {
  const result = Papa.parse<Record<string, unknown>>(fileContent, {
    header: true,
    skipEmptyLines: true,
  });

  const validRows: GuestRow[] = [];
  const errors: { row: number; message: string }[] = result.errors.map((error) => ({
    row: error.row === undefined ? 1 : error.row + 1,
    message: error.message,
  }));
  const rows = result.data;

  if (rows.length > MAX_GUEST_IMPORT_ROWS) {
    errors.push({
      row: MAX_GUEST_IMPORT_ROWS + 2,
      message: "Import files may contain no more than 2,000 guest rows.",
    });
    return { validRows, errors };
  }
  // Continues to validate each row against guestRowSchema...
```

---

## 15. Accessible Select Component

**File:** `src/components/ui/Select.tsx` (Lines 1–248)

```typescript
"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent } from "react";
import { createPortal } from "react-dom";

export interface SelectOption {
  label: string;
  value: string;
}

interface SelectProps {
  id?: string;
  name?: string;
  label?: string;
  ariaLabel?: string;
  ariaDescribedBy?: string;
  invalid?: boolean;
  value: string;
  options: readonly SelectOption[];
  onChange: (value: string) => void;
  className?: string;
}

export function Select({
  id,
  name,
  label,
  ariaLabel,
  ariaDescribedBy,
  invalid = false,
  value,
  options,
  onChange,
  className = "",
}: SelectProps) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const listId = `${controlId}-options`;
  const rootRef = useRef<HTMLDivElement>(null);
  const controlRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [open, setOpen] = useState(false);
  const [popupStyle, setPopupStyle] = useState<CSSProperties | null>(null);
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(0, options.findIndex((option) => option.value === value))
  );
  const selected = options.find((option) => option.value === value);
  const close = useCallback(() => {
    setOpen(false);
    setPopupStyle(null);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !rootRef.current?.contains(event.target) &&
        !popupRef.current?.contains(event.target)
      ) {
        close();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [close, open]);

  useEffect(() => {
    if (!open) return;

    const positionPopup = () => {
      const control = controlRef.current;
      if (!control) return;
      const rect = control.getBoundingClientRect();
      const gap = 8;
      const maxHeight = 288;
      const spaceBelow = Math.max(0, window.innerHeight - rect.bottom - gap);
      const spaceAbove = Math.max(0, rect.top - gap);
      const openAbove = spaceBelow < Math.min(maxHeight, options.length * 44 + 12) &&
        spaceAbove > spaceBelow;
      const availableHeight = Math.min(maxHeight, openAbove ? spaceAbove : spaceBelow);
      const width = Math.min(rect.width, window.innerWidth - 16);
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));

      setPopupStyle({
        position: "fixed",
        left,
        top: openAbove
          ? Math.max(8, rect.top - gap - availableHeight)
          : rect.bottom + gap,
        width,
        maxHeight: availableHeight,
        zIndex: 110,
      });
    };

    positionPopup();
    window.addEventListener("resize", positionPopup);
    window.addEventListener("scroll", positionPopup, true);
    return () => {
      window.removeEventListener("resize", positionPopup);
      window.removeEventListener("scroll", positionPopup, true);
    };
  }, [open, options.length]);

  useEffect(() => {
    if (open) optionRefs.current[activeIndex]?.focus();
  }, [activeIndex, open]);

  const choose = (index: number) => {
    const option = options[index];
    if (!option) return;
    onChange(option.value);
    setActiveIndex(index);
    close();
    rootRef.current?.querySelector("button")?.focus();
  };

  const onControlKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex(Math.max(0, options.findIndex((item) => item.value === value)));
      setOpen(true);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      close();
    }
  };

  const onOptionKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      rootRef.current?.querySelector("button")?.focus();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((index) => (index + delta + options.length) % options.length);
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      setActiveIndex(event.key === "Home" ? 0 : options.length - 1);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      choose(activeIndex);
    } else if (event.key === "Tab") {
      event.preventDefault();
      close();
      const control = controlRef.current;
      if (!control) return;
      const focusable = Array.from(
        document.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((element) => element.getClientRects().length > 0);
      const currentIndex = focusable.indexOf(control);
      focusable[currentIndex + (event.shiftKey ? -1 : 1)]?.focus();
    }
  };

  return (
    <div ref={rootRef} className={`relative min-w-0 ${className}`}>
      {label && (
        <label
          htmlFor={controlId}
          className="mb-1.5 block text-base font-medium text-ink"
        >
          {label}
        </label>
      )}
      {name && <input type="hidden" name={name} value={value} />}
      <button
        ref={controlRef}
        id={controlId}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
        aria-invalid={invalid || undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={
          open && options[activeIndex]
            ? `${listId}-${options[activeIndex].value}`
            : undefined
        }
        onClick={() => {
          setActiveIndex(Math.max(0, options.findIndex((item) => item.value === value)));
          if (open) close();
          else setOpen(true);
        }}
        onKeyDown={onControlKeyDown}
        className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border bg-surface px-4 py-2.5 text-left text-base text-ink shadow-[var(--shadow-sm)] transition-colors hover:border-ink focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink ${
          invalid ? "border-danger" : "border-border-strong"
        }`}
      >
        <span>{selected?.label ?? "Select an option"}</span>
        <svg
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        >
          <path d="m4 7 6 6 6-6" />
        </svg>
      </button>
      {open && popupStyle && typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popupRef}
            id={listId}
            role="listbox"
            aria-label={label ?? ariaLabel}
            onKeyDown={onOptionKeyDown}
            style={popupStyle}
            className="select-popup overflow-y-auto rounded-xl border border-border-strong bg-surface p-1.5 text-ink shadow-[var(--shadow-lg)]"
          >
            {options.map((option, index) => (
              <div
                key={option.value}
                id={`${listId}-${option.value}`}
                ref={(element) => {
                  optionRefs.current[index] = element;
                }}
                role="option"
                aria-selected={value === option.value}
                tabIndex={-1}
                onClick={() => choose(index)}
                className="flex min-h-11 cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-base text-ink outline-none hover:bg-brand-soft focus-visible:bg-brand-soft"
              >
                {option.label}
                {value === option.value && (
                  <span aria-hidden="true" className="text-sm text-ink-muted">
                    Selected
                  </span>
                )}
              </div>
            ))}
          </div>,
          document.body
        )}
    </div>
  );
}
```

---

## 16. Accessible Dialog & Sheet Component

**File:** `src/components/ui/Dialog.tsx` (Lines 1–140)

```typescript
"use client";

import { useEffect, useId, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type { ReactNode } from "react";

const emptySubscribe = () => () => {};

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  variant?: "dialog" | "sheet";
  className?: string;
}

export function Dialog({
  open,
  onClose,
  title,
  children,
  variant = "dialog",
  className = "",
}: DialogProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  useEffect(() => {
    if (!open) return;

    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const previousOverflow = document.body.classList.contains("dialog-open");
    document.body.classList.add("dialog-open");

    const focusableSelector =
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focusFirst = () => {
      const first = panelRef.current?.querySelector<HTMLElement>(
        focusableSelector
      );
      (first ?? panelRef.current)?.focus();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;

      const focusable = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(focusableSelector)
      ).filter((element) => element.getClientRects().length > 0);
      if (focusable.length === 0) {
        event.preventDefault();
        panelRef.current.focus();
      } else if (
        event.shiftKey &&
        document.activeElement === focusable[0]
      ) {
        event.preventDefault();
        focusable[focusable.length - 1].focus();
      } else if (
        !event.shiftKey &&
        document.activeElement === focusable[focusable.length - 1]
      ) {
        event.preventDefault();
        focusable[0].focus();
      } else if (!panelRef.current.contains(document.activeElement)) {
        event.preventDefault();
        focusable[0].focus();
      }
    };

    const frame = window.requestAnimationFrame(focusFirst);
    document.addEventListener("keydown", onKeyDown);

    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKeyDown);
      if (!previousOverflow) document.body.classList.remove("dialog-open");
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  const content = (
    <div
      className="dialog-backdrop fixed inset-0 z-[100] flex items-end justify-center bg-ink/55 p-0 sm:items-center sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`dialog-panel relative max-h-[92dvh] w-full overflow-y-auto border border-border-strong bg-surface text-ink shadow-[var(--shadow-lg)] focus:outline-none sm:max-w-xl ${
          variant === "sheet"
            ? "rounded-t-[28px] sm:rounded-[28px]"
            : "my-auto rounded-[28px]"
        } ${className}`}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-border-strong bg-surface px-5 py-4 sm:px-7">
          <h2 id={titleId} className="text-2xl text-ink">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border-strong text-ink transition-colors hover:bg-bg focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
            aria-label="Close dialog"
          >
            <svg
              aria-hidden="true"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <div className="px-5 py-5 sm:px-7 sm:py-7">{children}</div>
      </div>
    </div>
  );

  return mounted && typeof document !== "undefined"
    ? createPortal(content, document.body)
    : content;
}

export function Sheet(props: Omit<DialogProps, "variant">) {
  return <Dialog {...props} variant="sheet" />;
}
```

