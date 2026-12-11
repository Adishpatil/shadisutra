# AI_CONTEXT.md — Shadi Sutra Architecture & System Specification

> Comprehensive system, database, route, and security reference for the Shadi Sutra event management platform.

---

## 1. Project Summary

**Shadi Sutra** is an event management and production web application tailored for high-touch Indian celebrations: weddings, multi-day functions (Haldi, Mehendi, Sangeet, Reception), and milestone birthdays. The platform bridges public luxury marketing with operational administration and real-time client/guest coordination.

### User Personas & Main Value Promises

1. **Admin / Event Producer (Mobile & Tablet First)**
   - **Devices:** Smartphones and tablets on venue floors, plus desktop workstations.
   - **Promise:** Zero-latency event coordination on site. Fast creation and tracking of sub-event functions, vendor line items (lighting, flowers, decor, instruments), real-time budgets (paise-accurate integers, never float arithmetic), receipt tracking, expense tracking with vendor balance calculations, secure design file uploads (WebP, JPEG, PNG, PDF up to 10MB), guest list import/export (with formula injection shielding), and instantaneous generation of time-bounded, revocable Guest and Client share links with QR codes.
2. **Public Visitors (Prospective Clients)**
   - **Devices:** Mobile smartphones primarily, responsive desktop.
   - **Promise:** High-editorial luxury portfolio and enquiry flow. Frictionless venue-ready experience showcasing wedding, birthday, and function capabilities; an interactive enquiry bar; modal plan sheets; and honeypot-guarded, rate-limited direct contact forms.
3. **Guest-Link Viewers (`/e/[token]`)**
   - **Devices:** Mobile phones scanned via QR on invitations or shared via WhatsApp/SMS.
   - **Promise:** Dedicated, distraction-free digital itinerary without account creation or login. View schedule of sub-events in Indian Standard Time (IST), venue map links, function details, and live timeline milestones.
4. **Client-Link Viewers (`/c/[token]`)**
   - **Devices:** Private hosts/couples on smartphones.
   - **Promise:** Secure, private event portal protected by an optional 4–6 digit numeric PIN with progressive lockout and HMAC-signed session cookies (15-minute expiry). Clients view confirmed functions, live timelines, vendor item statuses, approved final design proofs, guest RSVP breakdowns, and (when toggled on by admin) transparent payment receipt history.

---

## 2. Technology Stack & Dependencies

### Exact Versions (`package.json`)

| Package | Version | Purpose in One Line |
|---|---|---|
| `next` | `16.4.2` | App Router framework with React Server Components, server actions, and Turbopack compiler. |
| `react` | `19.3.0` | Core UI component and hooks library for client and server rendering. |
| `react-dom` | `19.3.0` | React DOM renderer supporting React 19 concurrent features and portals. |
| `@supabase/supabase-js` | `^2.118.0` | Official Supabase JavaScript client for Postgres queries, Auth, and Storage. |
| `@supabase/ssr` | `^0.12.7` | Next.js App Router server and cookie adapter for Supabase sessions and JWTs. |
| `zod` | `^4.6.7` | Runtime TypeScript-first schema declaration and input validation library. |
| `papaparse` | `^5.7.0` | In-browser CSV parser used for guest list bulk import and validation. |
| `@types/papaparse` | `^5.5.2` | TypeScript definitions for PapaParse. |
| `exceljs` | `^4.4.0` | Excel spreadsheet generator for formatted XLSX guest exports and templates. |
| `qrcode` | `^1.5.4` | Server/client canvas and data-URL QR code rendering engine. |
| `qrcode.react` | `^4.2.0` | React SVG/Canvas wrapper for rendering live QR codes in client UI. |
| `server-only` | `^0.0.1` | Build-time guard preventing server-only utilities from bundling into client code. |
| `tailwindcss` | `^4` | Utility-first CSS engine v4 configured with `@theme inline`. |
| `@tailwindcss/turbopack`| `^4` | Turbopack build integration loader for Tailwind CSS v4. |
| `typescript` | `^5` | Static type checker for strict TypeScript. |
| `tsx` | `^4.23.15` | Fast TypeScript execute runner for operational scripts and database seeding. |
| `vite` | `^8.3.4` | Modern bundler backing the Vitest test runner. |
| `vitest` | `^5.0.5` | Unit and integration test runner for node and browser-like environments. |
| `eslint` | `^9` | Pluggable linting utility for JavaScript and TypeScript. |
| `eslint-config-next` | `16.4.2` | Next.js ESLint configuration rules and recommendations. |
| `@playwright/test` | `^1.64.1` | End-to-end browser automation framework for automated validation. |
| `@axe-core/playwright` | `^4.14.0` | Automated accessibility engine integrated into Playwright test runs. |

### Dependency Overrides
- `exceljs.uuid`: Overridden to `^11.1.1` to resolve transitive dependency security vulnerabilities.

### NPM Scripts (`package.json`)

- `npm run dev`: Boots Next.js development server with Turbopack on port 3000.
- `npm run build`: Compiles production build using Next.js 16.4.2.
- `npm run start`: Boots production HTTP server from compiled output.
- `npm run test`: Executes unit and integration test suite via `vitest run`.
- `npm run lint`: Runs ESLint 9 across repository files.
- `npm run a11y`: Runs Playwright accessibility test suite (`playwright.a11y.config.ts`).
- `npm run seed`: Runs `scripts/seed.ts` via `tsx` to seed baseline admin and fixtures in dev Supabase.
- `npm run backup`: Runs `scripts/backup.ts` to create snapshot dumps of critical tables.
- `npm run check:launch`: Executes deployment pre-flight verification script (`scripts/check-launch.ts`).
- `npm run check:images`: Validates public image asset presence against `src/data/images.ts`.

---

## 3. Route Map

| URL Path | File Path | Access Level | Enforcement Mechanism |
|---|---|---|---|
| `/` | `src/app/page.tsx` | Public | Open access; static shell with dynamic experience components. |
| `/about` | `src/app/about/page.tsx` | Public | Open access; static marketing page. |
| `/services` | `src/app/services/page.tsx` | Public | Open access; service catalog overview. |
| `/services/[slug]` | `src/app/services/[slug]/page.tsx` | Public | Open access; dynamic params for `weddings`, `birthdays`, `functions`. |
| `/gallery` | `src/app/gallery/page.tsx` | Public | Open access; filterable photo gallery. |
| `/contact` | `src/app/contact/page.tsx` | Public | Open access; contact form with honeypot + IP rate limiter. |
| `/privacy` | `src/app/privacy/page.tsx` | Public | Open access; static privacy terms. |
| `/terms` | `src/app/terms/page.tsx` | Public | Open access; static service agreement. |
| `/login` | `src/app/login/page.tsx` | Public / Unauthenticated | Redirects to `/admin` if already authenticated with AAL2 MFA; throttled at 5 attempts / 300s. |
| `/admin` | `src/app/admin/page.tsx` | Admin Only (AAL2) | Enforced by `proxy.ts`, `admin/layout.tsx` (user + profile + `aal2`), DB RLS. |
| `/admin/events` | `src/app/admin/events/page.tsx` | Admin Only (AAL2) | Inherited from `admin/layout.tsx` + `verifyAdminCaller()` in actions. |
| `/admin/events/[id]` | `src/app/admin/events/[id]/page.tsx` | Admin Only (AAL2) | Inherited from `admin/layout.tsx` + UUID validation. |
| `/admin/enquiries` | `src/app/admin/enquiries/page.tsx` | Admin Only (AAL2) | Inherited from `admin/layout.tsx` + RLS `Admin read enquiries`. |
| `/admin/money` | `src/app/admin/money/page.tsx` | Admin Only (AAL2) | Inherited from `admin/layout.tsx` + RLS `is_admin_aal2()`. |
| `/e/[token]` | `src/app/e/[token]/page.tsx` | Link-Only (Guest) | 24-byte base64url token matching active `event_share_links` record; IP rate-limited (30/60s). |
| `/c/[token]` | `src/app/c/[token]/page.tsx` | Link-Only + PIN-Gated (Client) | Active token check in `event_client_links`, plus optional 4–6 digit PIN verification. Session cookie HMAC authenticated. |
| `/scan/[kind]/[token]` | `src/app/scan/[kind]/[token]/page.tsx` | Public Gateway | Validates regex `^[A-Za-z0-9_-]{32}$` and routes to `/e/...` or `/c/...`. |
| `/api/health` | `src/app/api/health/route.ts` | Public API | IP rate limited (60/60s); returns operational status. |
| `/api/admin/designs/[id]/preview` | `src/app/api/admin/designs/[id]/preview/route.ts` | Admin Only | Enforces `verifyAdminCaller()`; generates short-lived signed URL to Supabase `event-files` and streams bytes. |
| `/api/c/[token]/session` | `src/app/api/c/[token]/session/route.ts` | Token + PIN Submission | Rate-limited (5 attempts / 15m); validates scrypt PIN hash; sets signed cookie. |
| `/api/e/[token]/designs/[id]` | `src/app/api/e/[token]/designs/[id]/route.ts` | Disabled | Returns 404 (design files are restricted to admin preview and client authenticated views). |

---

## 4. Folder Map

```
c:\Users\ASUS\Desktop\Shadisutra\
├── package.json                   # Dependency tree, npm scripts, and exceljs override
├── next.config.ts                 # Security headers (CSP, HSTS, X-Frame-Options), Turbopack rules
├── src/
│   ├── proxy.ts                   # Next.js edge request proxy (CSP generation, admin session redirect)
│   ├── app/                       # Next.js App Router root
│   │   ├── layout.tsx             # Root document layout, Google Fonts (Bricolage, Inter, Fraunces)
│   │   ├── globals.css            # Tailwind v4 theme variables, animations, and typography tokens
│   │   ├── error.tsx              # Segment error boundary
│   │   ├── global-error.tsx       # Root error boundary for fatal runtime exceptions
│   │   ├── not-found.tsx          # 404 handler
│   │   ├── (public pages)/        # /, /about, /services, /gallery, /contact, /privacy, /terms
│   │   ├── login/                 # Admin credential + TOTP MFA authentication view & actions
│   │   ├── admin/                 # Admin layout, dashboard, event management, money, enquiries
│   │   ├── e/[token]/             # Public guest link dynamic view
│   │   ├── c/[token]/             # Private client link dynamic view (PIN-gated)
│   │   ├── scan/[kind]/[token]/   # QR scanner landing redirect gateway
│   │   └── api/                   # API routes (/health, /admin/designs, /c/[token]/session)
│   ├── components/
│   │   ├── layout/                # Navbar, Footer, SiteShell, StickyContactButtons
│   │   ├── ui/                    # Select, Dialog, Button, Section, CardFrame, LineArt, BrandLogo
│   │   ├── sections/              # HomeExperience, ContactForm, GalleryView, GuestSchedule, PlanEventSheet
│   │   └── admin/                 # EventDetailClient, BudgetPaymentsTab, EventMoneyTab, DesignsTab, etc.
│   ├── config/
│   │   ├── site.ts                # Brand name, phone, WhatsApp, email, hours, address, siteLinks
│   │   └── seo.ts                 # Canonical URL generator and JSON-LD structured schema
│   ├── data/
│   │   ├── images.ts              # Registered image slots, dimensions, and focal points
│   │   ├── image-availability.ts  # Node fs check verifying image file presence
│   │   ├── gallery.json           # Curated gallery records (weddings, birthdays, functions)
│   │   └── graphics.ts            # SVG vector path data for luxury flourishes
│   ├── lib/
│   │   ├── date-time.ts           # IST Kolkata date/time parsers and 12-hour AM/PM formatters
│   │   ├── format.ts              # Currency (INR) and number formatting helpers
│   │   ├── types.ts               # Core domain interfaces
│   │   ├── validation.ts          # Zod validation schemas for forms
│   │   ├── admin/                 # Event, budget, payment, expense, design actions and calculators
│   │   ├── auth/                  # verifyAdminCaller, synthetic email mapping, auth schemas
│   │   ├── events/                # Guest share links, client share links, HMAC session tokens
│   │   ├── guests/                # Guest list engine, CSV parser, Excel generator, formula sanitizer
│   │   ├── security/              # Rate limiter (HMAC + DB RPC) and PIN progressive lockout
│   │   └── supabase/              # Server client, admin service-role client, config validator, types
│   └── tests/                     # Vitest test suite for auth, budget, guests, health, security, validation
├── supabase/
│   ├── migrations/                # 9 SQL migrations (001 through 010) defining schema, RLS, triggers
│   └── tests/                     # SQL test scripts verifying RLS rules under anon, customer, admin
└── scripts/                       # Operational scripts (seed, backup, launch checks, image checks)
```

---

## 5. Request Flows

### 1. Contact Form Submission
* **Order:** `ContactForm.tsx` (Client) $\rightarrow$ `submitEnquiryAction` (`src/app/contact/actions.ts`) $\rightarrow$ `consumeRateLimit` (`src/lib/security/rate-limit.ts`) $\rightarrow$ `createClient()` (`src/lib/supabase/server.ts`) $\rightarrow$ Postgres `public.enquiries`.
* **Summary:** The client form captures inputs and an invisible `website_hp` honeypot field. If the honeypot contains characters, success is returned silently without database writes. Valid payloads pass through `enquirySchema` Zod validation, followed by IP-hashed rate limiting (1 submission per 10 seconds). The server client inserts the row into `public.enquiries` with anon/authenticated permissions.

### 2. Admin Login and MFA
* **Order:** `src/app/login/page.tsx` $\rightarrow$ `loginAction` (`src/app/login/actions.ts`) $\rightarrow$ `sanitizeUsername` & `usernameToEmail` $\rightarrow$ `consumeRateLimit` (5 attempts / 300s) $\rightarrow$ `supabase.auth.signInWithPassword` $\rightarrow$ `profiles` table lookup $\rightarrow$ `supabase.auth.mfa.getAuthenticatorAssuranceLevel` $\rightarrow$ `verifyMfaAction` $\rightarrow$ Redirect to `/admin`.
* **Summary:** Admins log in using an alphanumeric username mapped to an internal synthetic email (`username@admin.shadisutra.local`). Passwords authenticate against Supabase Auth. If valid, the system verifies `profiles.role === 'admin'` and `access_enabled === true`. If the user is at `aal1`, TOTP challenge or QR enrollment is initiated; upon entering a valid 6-digit TOTP code, the session upgrades to `aal2` and redirects to `/admin`.

### 3. Edge Proxy (`src/proxy.ts`)
* **Order:** Incoming HTTP Request $\rightarrow$ `proxy(request)` $\rightarrow$ Generate 16-byte cryptographic nonce $\rightarrow$ `buildCsp(nonce)` $\rightarrow$ Check route privacy $\rightarrow$ Evaluate Supabase session cookies $\rightarrow$ `applySecurityHeaders` $\rightarrow$ `NextResponse`.
* **Summary:** Every non-static asset request generates a unique cryptographic nonce applied to strict CSP headers (`script-src 'self' 'nonce-...' 'strict-dynamic'`). If an admin route is requested without an authenticated session, the proxy immediately issues a 307 redirect to `/login`. Responses receive strict security headers (`X-Frame-Options: DENY`, `no-store`, `no-referrer` on private routes).

### 4. Admin Layout Check (`src/app/admin/layout.tsx`)
* **Order:** Navigation to `/admin/*` $\rightarrow$ `AdminLayout` server component $\rightarrow$ `isSupabaseConfigured()` & `isAdminClientConfigured()` $\rightarrow$ `createClient().auth.getUser()` $\rightarrow$ Query `profiles` $\rightarrow$ `mfa.getAuthenticatorAssuranceLevel()` $\rightarrow$ Render shell or `redirect("/login")`.
* **Summary:** Server-side guard verifying both Supabase environment configuration and caller authentication. Queries the `profiles` table to ensure the user is an active administrator (`role = 'admin'` and `access_enabled = true`). Confirms `currentLevel === 'aal2'`; if MFA is missing or unverified, redirects to `/login`.

### 5. Create and Edit Event
* **Order:** Admin Modal $\rightarrow$ `createEventAction` (`src/lib/admin/event-actions.ts`) $\rightarrow$ `verifyAdminCaller()` $\rightarrow$ Zod parse (`name`, `date`, `venue`, `budgetTotalPaise`) $\rightarrow$ Insert `public.events` $\rightarrow$ Insert `public.budgets` $\rightarrow$ `revalidatePath`.
* **Summary:** Requires AAL2 admin caller verification. Converts rupee input string to integer paise, validates ISO date formats, and creates the event in `public.events`. In the same operation, writes the baseline agreed budget to `public.budgets`. If the budget insert fails, an automatic rollback deletes the orphaned event row.

### 6. Sub-Event Functions and Items
* **Order:** `EventDetailClient.tsx` $\rightarrow$ `addFunctionAction` / `addItemAction` (`src/lib/admin/event-actions.ts`) $\rightarrow$ `verifyAdminCaller()` $\rightarrow$ Insert/Update `public.event_functions` / `public.event_items` $\rightarrow$ `revalidatePath`.
* **Summary:** Functions represent distinct sub-events (e.g. Sangeet, Wedding) with specific dates and start times. Line items (decor, lighting, sound, catering) attach to functions with vendor cost tracking in integer paise and execution status flags (`pending`, `in_progress`, `done`).

### 7. Timeline Coordination
* **Order:** `TimelineTab.tsx` $\rightarrow$ `addTimelineEntryAction` (`src/lib/admin/timeline-actions.ts`) $\rightarrow$ `verifyAdminCaller()` $\rightarrow$ Combine date + IST time into UTC ISO timestamp $\rightarrow$ Insert `public.timeline_entries` $\rightarrow$ `revalidatePath`.
* **Summary:** Admins define chronological milestones. Input time in Indian Standard Time (`Asia/Kolkata`) is converted via `dateTimeKolkataToIso` to UTC for consistent database storage, while formatting back to IST on guest and client screens.

### 8. Guests and Import/Export
* **Order:** `GuestListTab.tsx` $\rightarrow$ `parseGuestCSV` (`src/lib/guests/guest-engine.ts`) $\rightarrow$ Client Zod validation + formula sanitization $\rightarrow$ `bulkInsertGuestsAction` (`src/lib/guests/actions.ts`) $\rightarrow$ Insert `public.guests`.
* **Summary:** Admins can import up to 2,000 guests via CSV. Formula injection attacks (`=`, `+`, `-`, `@`) are neutralized by prepending single quotes (`'`). Export uses `ExcelJS` to stream clean XLSX workbooks with auto-fitted columns and party counts.

### 9. Payments and Expenses (Financial Engine)
* **Order:** `BudgetPaymentsTab.tsx` / `EventMoneyTab.tsx` $\rightarrow$ `recordPaymentAction` / `recordExpenseAction` $\rightarrow$ `calculateEventBudget` & `calculateEventMoney` $\rightarrow$ Triggers update audit log.
* **Summary:** Rupee amounts are converted to integer paise to eliminate floating-point drift. Payments received increase `totalPaidPaise` against `agreedPaise`. Vendor expenses record category, tax, and paid amounts to determine vendor balances (`owedToVendors`) and net profitability (`agreedTotal - totalExpenses`).

### 10. Design Upload and Signed URLs
* **Order:** `DesignsTab.tsx` $\rightarrow$ `uploadDesignAction` (`src/lib/admin/design-actions.ts`) $\rightarrow$ `verifyAdminCaller()` $\rightarrow$ Validate magic bytes & MIME (PNG, JPEG, WebP, PDF) $\rightarrow$ Upload to Supabase bucket `event-files` $\rightarrow$ Insert `public.designs` $\rightarrow$ Preview via streaming proxy `/api/admin/designs/[id]/preview`.
* **Summary:** File uploads are strictly validated by inspecting the first 8 bytes for binary file signatures. Files are stored under `${eventId}/${designId}/${filename}` in the private `event-files` bucket. To prevent exposing persistent signed URLs to clients, preview requests are proxied and streamed through the server with `no-store` headers.

### 11. Guest Link Access (`/e/[token]`)
* **Order:** Guest accesses `/e/[token]` $\rightarrow$ `getPublicSharedEvent` (`src/lib/events/public-share.ts`) $\rightarrow$ IP rate limit check (30/60s) $\rightarrow$ Validate 24-byte token regex $\rightarrow$ Query `public.event_share_links` $\rightarrow$ Fetch non-sensitive event, functions, timeline $\rightarrow$ Render guest card.
* **Summary:** Unauthenticated, rate-limited public view. Checks token expiration and revocation. Returns only event name, date, venue, function schedule, and timeline. Financials, vendor items, guest lists, and designs are completely excluded.

### 12. Client Link, PIN and Lockout (`/c/[token]`)
* **Order:** Client accesses `/c/[token]` $\rightarrow$ Validate token in `public.event_client_links` $\rightarrow$ Check cookie `client_link_[hash]` HMAC $\rightarrow$ If missing, render PIN Gate $\rightarrow$ POST `/api/c/[token]/session` $\rightarrow$ Verify scrypt PIN hash $\rightarrow$ Set signed cookie (15m maxAge).
* **Summary:** Private event view. If a PIN is configured, the client enters a 4–6 digit PIN. The session API enforces a maximum of 5 attempts within 15 minutes before locking. Valid PIN derivation issues an HMAC-signed cookie scoped to `/c/[token]`. Authenticated clients view timelines, confirmed functions, approved designs, and guest counts.

### 13. QR Code Generation
* **Order:** Admin opens Share Panel $\rightarrow$ Dynamic import `import("qrcode")` $\rightarrow$ `QRCode.toDataURL(qrTarget)` $\rightarrow$ Target URL: `/scan/[kind]/[token]` $\rightarrow$ Download PNG or render on screen.
* **Summary:** QR codes encode `/scan/guest/[token]` or `/scan/client/[token]` instead of raw URLs. When scanned by a phone camera, the landing page provides a clean preview and redirects to the full event view.

### 14. Rate Limiting Engine
* **Order:** Request $\rightarrow$ `rateLimitKey(headers, scope, id)` $\rightarrow$ SHA-256 HMAC hash using `SUPABASE_SERVICE_ROLE_KEY` $\rightarrow$ Stored Procedure `consume_rate_limit(p_key_hash, p_limit, p_window_seconds)` $\rightarrow$ Returns boolean.
* **Summary:** Distributed rate limiter backed by Postgres. The client IP is derived from `x-real-ip` or `x-forwarded-for` and hashed with the secret service key. The DB function increments hits in a sliding window and prunes entries older than 24 hours.

### 15. Audit Log System
* **Order:** DB Mutation on `payments`, `event_expenses`, `profiles` $\rightarrow$ PostgreSQL `AFTER INSERT OR UPDATE OR DELETE` Trigger $\rightarrow$ Function `log_payment_change()` / `log_event_expense_change()` $\rightarrow$ Insert `public.audit_log`.
* **Summary:** Automatic, tamper-resistant auditing. Triggers capture `operation`, `table_name`, `record_id`, `old_data`, and `new_data`. Row-level mutations on the `audit_log` table are rejected by `prevent_audit_log_mutation()`.

---

## 6. Database Architecture

### Complete Tables & Constraints Schema

```sql
-- 1. PROFILES
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('admin', 'customer')),
  full_name text,
  phone text,
  access_enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. EVENTS
CREATE TABLE public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  type text NOT NULL CHECK (type IN ('wedding', 'birthday', 'function')),
  date date NOT NULL,
  venue text NOT NULL,
  status text NOT NULL DEFAULT 'planning' CHECK (status IN ('planning', 'finalized', 'completed', 'cancelled')),
  customer_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  client_name text,
  client_phone text,
  show_payments_to_customer boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_events_date ON public.events(date);
CREATE INDEX idx_events_status ON public.events(status);

-- 3. EVENT_FUNCTIONS
CREATE TABLE public.event_functions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  name text NOT NULL,
  date date NOT NULL,
  start_time time,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_event_functions_event_id ON public.event_functions(event_id);

-- 4. EVENT_ITEMS
CREATE TABLE public.event_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  function_id uuid NOT NULL REFERENCES public.event_functions(id) ON DELETE CASCADE,
  title text NOT NULL,
  category text NOT NULL CHECK (category IN ('lighting', 'flowers', 'decor', 'instruments', 'other')),
  vendor_name text,
  cost numeric(12,2) NOT NULL DEFAULT 0.00 CHECK (cost >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'done')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_event_items_function_id ON public.event_items(function_id);

-- 5. BUDGETS
CREATE TABLE public.budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE UNIQUE,
  agreed_total numeric(12,2) NOT NULL DEFAULT 0.00 CHECK (agreed_total >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 6. PAYMENTS
CREATE TABLE public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  paid_on date NOT NULL DEFAULT CURRENT_DATE,
  mode text NOT NULL CHECK (mode IN ('cash', 'upi', 'bank_transfer', 'cheque', 'other')),
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_payments_event_id ON public.payments(event_id);

-- 7. EVENT_EXPENSES
CREATE TABLE public.event_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN ('lighting','flowers','decor','instruments','venue','food','staff','travel','other')),
  vendor_name text,
  description text,
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  tax_amount numeric(12,2) NOT NULL DEFAULT 0.00 CHECK (tax_amount >= 0),
  amount_paid numeric(12,2) NOT NULL DEFAULT 0.00 CHECK (amount_paid >= 0),
  payment_status text NOT NULL CHECK (payment_status IN ('unpaid','partial','paid')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_event_expenses_event ON public.event_expenses(event_id);

-- 8. DESIGNS
CREATE TABLE public.designs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  title text NOT NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  file_path text NOT NULL,
  is_final boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_designs_event_id ON public.designs(event_id);

-- 9. TIMELINE_ENTRIES
CREATE TABLE public.timeline_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  title text NOT NULL,
  starts_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_timeline_entries_event_id ON public.timeline_entries(event_id);

-- 10. GUESTS
CREATE TABLE public.guests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  name text NOT NULL,
  phone text,
  party_size integer NOT NULL DEFAULT 1 CHECK (party_size >= 1 AND party_size <= 50),
  rsvp text NOT NULL DEFAULT 'pending' CHECK (rsvp IN ('pending', 'yes', 'no')),
  table_no text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_guests_event_id ON public.guests(event_id);

-- 11. ENQUIRIES
CREATE TABLE public.enquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('wedding', 'birthday', 'function')),
  event_date date,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 12. EVENT_SHARE_LINKS (Guest)
CREATE TABLE public.event_share_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE CHECK (token ~ '^[A-Za-z0-9_-]{32}$'),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_event_share_links_token ON public.event_share_links(token);

-- 13. EVENT_CLIENT_LINKS (Client)
CREATE TABLE public.event_client_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE CHECK (token ~ '^[A-Za-z0-9_-]{32}$'),
  pin_hash text CHECK (pin_hash IS NULL OR pin_hash ~ '^scrypt\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{86}$'),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX event_client_links_one_active_per_event_idx ON public.event_client_links (event_id) WHERE revoked_at IS NULL;

-- 14. EVENT_SHARE_RATE_LIMITS
CREATE TABLE public.event_share_rate_limits (
  key_hash text PRIMARY KEY CHECK (key_hash ~ '^[A-Za-z0-9_-]{43}$'),
  window_started_at timestamptz NOT NULL DEFAULT now(),
  hits integer NOT NULL DEFAULT 1 CHECK (hits >= 1),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 15. AUDIT_LOG
CREATE TABLE public.audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  table_name text NOT NULL,
  record_id uuid,
  old_data jsonb,
  new_data jsonb,
  ip_address inet,
  created_at timestamptz NOT NULL DEFAULT now()
);
```

### Row Level Security (RLS) & Helper Functions

* **`is_admin()` Function:**
  ```sql
  CREATE OR REPLACE FUNCTION public.is_admin()
  RETURNS boolean LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
    SELECT EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'admin' AND access_enabled = true
    );
  $$;
  ```
* **`is_admin_aal2()` Function:**
  ```sql
  CREATE OR REPLACE FUNCTION public.is_admin_aal2()
  RETURNS boolean LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
    SELECT (auth.jwt() ->> 'aal') = 'aal2' AND EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'admin' AND access_enabled = true
    );
  $$;
  ```
* **RLS Policies Summary:**
  * `profiles`: Admin full access via `is_admin()`. Customer can only read own profile (`id = auth.uid()`).
  * `events`, `event_functions`, `event_items`, `budgets`, `payments`, `designs`, `timeline_entries`, `guests`: Admin full access via `is_admin_aal2()` or `is_admin()`. All customer direct access policies have been revoked and dropped.
  * `enquiries`: `Public insert enquiries` (`WITH CHECK (true)`); `Admin read enquiries` (`USING (is_admin())`).
  * `event_share_links`, `event_client_links`, `event_expenses`: Admin only access via `is_admin_aal2()`.
  * `audit_log`: Admin view only (`USING (is_admin_aal2())`). Mutations prevented by `prevent_audit_log_mutation()` trigger.

### Grants Summary (SQL Privilege Matrix)

* **`anon` Role:**
  * `USAGE` on schema `public`.
  * `INSERT` on table `public.enquiries`.
  * `SELECT` on `storage.objects` where `bucket_id = 'gallery'`.
  * *All other table privileges and functions revoked.*
* **`authenticated` Role:**
  * `USAGE` on schema `public`.
  * `SELECT`, `INSERT`, `UPDATE`, `DELETE` on `profiles`, `events`, `event_functions`, `event_items`, `budgets`, `payments`, `designs`, `timeline_entries`, `guests`, `event_share_links`, `event_client_links`, `event_expenses` (gated by RLS).
  * `SELECT` on `enquiries`, `audit_log`.
  * `EXECUTE` on `is_admin()`, `is_admin_aal2()`.
* **`service_role`:**
  * Full administrative privileges across all tables, sequences, and functions (including `consume_rate_limit`).

### Storage Buckets & Policies

1. **`gallery` (Public Bucket):**
   * Purpose: Static luxury marketing photos.
   * RLS: Public read access (`SELECT`) to anyone. Write access (`INSERT`, `UPDATE`, `DELETE`) restricted to active administrators.
2. **`event-files` (Private Bucket):**
   * Purpose: Sensitive client event design proofs, sketches, and PDFs.
   * RLS: All public and anonymous access blocked. Direct customer read policies dropped. Write and read operations restricted strictly to `is_admin_aal2()`.

### Migration Inventory

| Migration File | Title / Purpose |
|---|---|
| `001_initial_schema.sql` | Baseline tables (`profiles`, `events`, `budgets`, `payments`, `guests`, `enquiries`, `audit_log`), updated_at triggers, and helper functions. |
| `002_rls_and_storage.sql` | Enabled and forced RLS across all tables; created initial storage buckets and policies. |
| `003_phase2_security.sql` | Hardened RLS search paths, audit triggers, and initial customer financial summary view. |
| `004_grants.sql` | Explicit PostgREST grant matrix revoking implicit public permissions and defining least-privilege roles. |
| `006_phase3_event_sharing.sql` | Added `event_share_links` and `event_share_rate_limits` table with `consume_rate_limit` RPC. |
| `007_phase4a_admin_data.sql` | Added `client_name` and `client_phone` to `events`; dropped legacy customer direct RLS policies. |
| `008_phase4b_finance_designs.sql` | Enforced AAL2 MFA requirement (`is_admin_aal2()`) on finance, design, and audit tables. |
| `009_fix_rate_limit_timestamp.sql` | Resolved timezone timestamp calculation in `consume_rate_limit` and restricted execution to `service_role`. |
| `010_phase8_links_expenses.sql` | Created `event_client_links` (PIN-gated tokens) and `event_expenses` table with financial tracking. |

---

## 7. Security Architecture

### Security Controls Matrix

| Control | Enforced Where | Threat Mitigated |
|---|---|---|
| **Nonced CSP** | `src/proxy.ts` | Prevents Cross-Site Scripting (XSS), script injection, and clickjacking. |
| **AAL2 MFA Requirement** | `src/app/admin/layout.tsx`, `verify-admin.ts`, DB RLS | Defends admin console against credential stuffing and session theft. |
| **Synthetic Email Mapping** | `src/lib/auth/synthetic-email.ts` | Masks internal auth identities; avoids exposing admin email addresses. |
| **Token Uniformity (24-byte base64url)** | `public-share.ts`, `client-share.ts` | Eliminates enumeration and brute-force token prediction. |
| **Scrypt PIN Derivation** | `src/lib/events/client-link-access.ts` | Protects short 4–6 digit client PINs against offline dictionary attacks. |
| **Sliding Window IP Rate Limiting** | `rate-limit.ts` + `consume_rate_limit` | Mitigates Denial of Service (DoS) and automated brute-force attempts. |
| **Formula Injection Neutralization** | `src/lib/guests/guest-engine.ts` | Neutralizes CSV/Excel formula execution (`=`, `+`, `-`, `@`) in spreadsheets. |
| **MIME & Magic Bytes Inspection** | `design-validation.ts` | Prevents malicious file uploads masking as images or PDFs. |
| **Streaming File Proxy** | `/api/admin/designs/[id]/preview` | Prevents leaking persistent storage tokens or signed bucket URLs to clients. |
| **Honeypot Field (`website_hp`)** | `src/app/contact/actions.ts` | Silently filters automated spam bots without burdening human visitors. |

### Database Attack Surface: Anon Role Capabilities

If an attacker obtains the public Supabase URL and Anon Key and calls the database API directly (bypassing the website):
1. **Can they read events, guests, designs, or financials?** No. `SELECT` is revoked on all sensitive tables, and RLS enforces `is_admin_aal2()` or authenticated roles.
2. **Can they read enquiries?** No. Only `INSERT` is granted to `anon`. `SELECT` is denied.
3. **Can they spam enquiries?** Yes, directly against PostgREST if not throttled by Cloudflare/Supabase gateway (though through the app, server actions enforce a 10s rate limit).
4. **Can they call `consume_rate_limit`?** No. In migration 009, execution permissions were revoked from `anon` and `authenticated` and granted solely to `service_role`.
5. **Can they view the storage bucket?** They can only view files in the public `gallery` bucket. The `event-files` bucket rejects all unauthenticated and non-admin requests.

---

## 8. Configuration Reference

### Security Headers & Content Security Policy (`next.config.ts` & `src/proxy.ts`)

- **`Content-Security-Policy`:**
  - `default-src 'self'`: Restricts resource loading to origin.
  - `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`: Allows only trusted scripts signed with a per-request cryptographic nonce.
  - `style-src 'self' 'unsafe-inline'`: Permits CSS styles and Tailwind utility rules.
  - `img-src 'self' data: blob:`: Allows local WebP assets, QR data URLs, and blob previews.
  - `font-src 'self'`: Restricts font assets to self-hosted or bundled fonts.
  - `connect-src 'self' https://<supabase-id>.supabase.co wss://...`: Limits background network connections strictly to the application origin and the configured Supabase endpoint.
  - `frame-ancestors 'none'`: Blocks embedding in iframes (anti-clickjacking).
- **`Strict-Transport-Security`:** `max-age=63072000; includeSubDomains; preload` (enforced on production deployments).
- **`X-Content-Type-Options`:** `nosniff`.
- **`Referrer-Policy`:** `strict-origin-when-cross-origin` on public pages; `no-referrer` on `/admin`, `/login`, `/e/*`, and `/c/*`.
- **`Cache-Control`:** `no-store, max-age=0` on all private, admin, and token routes.

### Tailwind Theme Tokens (`src/app/globals.css`)

```css
:root {
  --bg: #FDFDFF;               /* Crisp warm white background */
  --surface: #FFFFFF;          /* Pure white card surface */
  --ink: #16120E;              /* Deep warm charcoal/black */
  --ink-muted: #5C5650;        /* Muted secondary body text */
  --border: #E8E6E1;           /* Subtle border stroke */
  --border-strong: #8A8178;    /* High-contrast border stroke */
  --brand: #F42902;            /* Signature Vermilion Red */
  --brand-strong: #D92300;     /* Deep Red interaction state */
  --brand-soft: #FFE9E4;       /* Soft Red wash */
  --lime: #C6F51C;             /* Vibrant Acid Lime highlight */
  --danger: #B42318;           /* Error text and indicators */
  --danger-light: #FEE4E2;     /* Error background tint */
  --success: #217449;          /* Confirmation indicator */
  --success-light: #EAFBF1;     /* Confirmation background tint */
  --warning: #9B4A00;          /* Warning indicator */
  --warning-light: #FFF5EB;     /* Warning background tint */
}
```

### Fonts (`src/app/layout.tsx` & `src/lib/fonts.ts`)
- **Heading:** `Bricolage Grotesque` (weight 600, display: swap) $\rightarrow$ `--font-bricolage`.
- **Body:** `Inter` (variable, display: swap) $\rightarrow$ `--font-inter`.
- **Display Serif:** `Fraunces` (weight 400 normal/italic) $\rightarrow$ `--font-fraunces`.

### Data Files Shape
- `src/config/site.ts`: Houses business name, phone, WhatsApp number, email, operating hours, and physical address. Derives formatted `tel:`, `mailto:`, and `wa.me` links via `hasSiteValue()`.
- `src/data/images.ts`: Maps slots (`hero`, `heroMobile`, `about`, `homeWedding`, `homeBirthday`) to file paths, aspect ratios, alt text, and `{x, y}` focal points.
- `src/data/gallery.json`: Array of `{ src, category, alt, width, height, featured }` objects.

---

## 9. UI Components & Layout Architecture

### Shared Components

1. **`Navbar` (`src/components/layout/Navbar.tsx`):**
   - Fixed header with scroll-direction awareness.
   - Mobile menu portalled directly to `document.body` to prevent transform clipping.
   - Includes navigation links, lime CTA, and safe-area contact pills.
2. **`Footer` (`src/components/layout/Footer.tsx`):**
   - Dark ink footer with brand mark, service directories, and safe-area padding for mobile navigation bars.
3. **`StickyContactButtons` (`src/components/layout/StickyContactButtons.tsx`):**
   - 52px floating Call and WhatsApp pills fixed at bottom right with `calc(16px + env(safe-area-inset-bottom))`.
4. **`Select` (`src/components/ui/Select.tsx`):**
   - Fully accessible custom select (combobox/listbox pattern).
   - Portals the popup menu to `document.body` with dynamic viewport positioning to avoid clipping.
5. **`Dialog` & `Sheet` (`src/components/ui/Dialog.tsx`):**
   - Accessible modal dialogs and sliding bottom/side sheets with focus traps, escape key listeners, and body scroll locking.
6. **`Section` (`src/components/ui/Section.tsx`):**
   - Tonal section container supporting `white`, `soft`, `red`, `lime`, and `ink` colorways.
7. **`CardFrame` (`src/components/ui/CardFrame.tsx`):**
   - Scalloped invitation ticket frame for guest and client invitations.

### Home Page Sections (`src/components/sections/HomeExperience.tsx`)
1. **Hero Stage:** High-impact editorial photography, headline typography, and mobile "Plan your event" trigger / desktop enquiry bar.
2. **Services Grid:** Interactive wedding, birthday, and corporate function cards.
3. **Experience / Process:** Step-by-step event orchestration walkthrough.
4. **Curated Gallery Preview:** Featured visual showcases with category filter tabs.
5. **Direct Contact Section:** Embedded enquiry form with instant feedback.

---

## 10. Development Conventions

1. **Server Actions Pattern:**
   - Declared with `"use server";` and `import "server-only";`.
   - Never throw raw exceptions to clients; return typed `{ success: true, ... }` or `{ success: false, error: string }` results.
   - Validate caller authentication on the first line via `await verifyAdminCaller()`.
2. **Form Validation:**
   - Dual-layer: Client-side Zod validation for instant UX feedback; server-side Zod validation before any database mutation.
3. **Terminology: "Customer" vs "Client":**
   - *Database schema:* Retains legacy `customer_id` and `show_payments_to_customer` from Phase 1.
   - *User Experience & Application code:* Uniformly standardized on **"Client"** (`client_name`, `client_phone`, `event_client_links`, `/c/[token]`, `ClientShareLinkPanel`).
4. **Money & Numbers:**
   - Rupee values are parsed and manipulated as integer **paise** (`rupees * 100`). Database fields use `numeric(12,2)`. Floats are never used for currency accumulation.

---

## 11. Test Coverage & Verification

### Vitest Test Suite (`src/tests/` and `tests/`) — 36 Tests Passing

1. `src/tests/security.test.ts`: Verifies `SUPABASE_SERVICE_ROLE_KEY` is never bundled into client components; verifies no client file imports `supabase/admin`; verifies admin routes require `aal2`.
2. `src/tests/health-route.test.ts`: Validates rate limiting and fail-closed behavior on `/api/health`.
3. `src/tests/public-events.test.ts`: Proves token regex rejection, timing safety, and rate-limit responses on `/e/[token]`.
4. `src/tests/validation.test.ts`: Confirms honeypot bot rejection, phone regex rules, and minimum length checks on enquiries.
5. `src/tests/budget.test.ts`: Asserts paid, remaining, and percentage calculations, overpayment handling, and division-by-zero guards.
6. `src/tests/phase4b.test.ts`: Tests paise-level precision and design file signature matching.
7. `src/tests/auth.test.ts`: Verifies username sanitization and synthetic email mapping.
8. `src/tests/guests.test.ts`: Tests formula injection shielding (`='`, `+'`), 2,000-row limits, and Excel export buffers.
9. `tests/date-time.test.ts`: Tests IST Kolkata parsing, formatting, and 12-hour conversions.
10. `tests/money-calculations.test.ts`: Asserts vendor balance and profit math.
11. `tests/pin-lockout.test.ts`: Validates 5-attempt rate-limit lockout logic.

### SQL Integration Tests (`supabase/tests/`)
- `rls_tests.sql`: Tests multi-tenant isolation across Admin, Customer 1, Customer 2, and Anon roles.
- `phase4a_admin_only_rls.sql`: Asserts anonymous and non-admin callers cannot read `events`, `functions`, or `guests`.
- `phase4b_money_storage_rls.sql`: Validates financial tables and `event-files` bucket access rules.
- `phase8_links_expenses_rls.sql`: Asserts `event_client_links` and `event_expenses` are inaccessible to unauthorized roles.

---

## 12. Git History & Change Hotspots

### Last 40 Commits
1. `111ba09` Mobile UI
2. `e3f27f7` Final Chnages !
3. `8e62c68` new colour grid
4. `fe85257` New colour For UI
5. `4b8bbdc` UI redesign 3
6. `19096f3` UI redisign and QR code Problem solved !
7. `1f71d99` UI redesign - V2
8. `c8384d8` Before hallmark
9. `c83f3b2` Phase 8
10. `dbd5ab5` Bugs fixed
11. `b232eca` admin button position updated
12. `5a37557` deployment
13. `96843bc` deployment
14. `f68851f` deployment
15. `f4a609b` Phase 6 part B
16. `c06f00a` Phase 6 completed !
17. `05b39fc` Phase 4 completed
18. `e848edb` phase 3 done !
19. `5cd18ae` RLS completed and superbase connected
20. `00592e9` phase 5 done
21. `b83da74` phase 4 done !
22. `4443765` phase 3 done !
23. `8dd2300` phase 2 done

### Files Changed Most Often
1. `src/components/layout/Navbar.tsx` (11 revisions)
2. `src/components/admin/EventDetailClient.tsx` (10 revisions)
3. `src/components/layout/Footer.tsx` (10 revisions)
4. `src/app/globals.css` (10 revisions)
5. `src/app/login/page.tsx` (9 revisions)
6. `src/app/page.tsx` (9 revisions)
7. `src/components/layout/SiteShell.tsx` (8 revisions)
8. `src/app/services/page.tsx` (8 revisions)

---

## 13. Performance & Route Classification

* **Static Public Routes (SSG/ISR eligible):**
  - `/`, `/about`, `/services`, `/gallery`, `/privacy`, `/terms`.
* **Dynamic Routes (Server-rendered on request):**
  - `/login`: Must read session cookies and headers.
  - `/admin/*`: Fully dynamic; user authentication and database queries required on every request.
  - `/e/[token]`: `force-dynamic`, `revalidate = 0`; rate limits and token expiry evaluated per request.
  - `/c/[token]`: `force-dynamic`, `revalidate = 0`; PIN sessions and auth evaluated per request.
* **Identified Optimization Opportunities:**
  - `Select.tsx` and `Dialog.tsx` portal rendering on mobile ensures zero layout shift.
  - Lazy load dynamic heavy packages (`exceljs`, `papaparse`, `qrcode`) via `import()` so public pages remain lightweight.
  - Replace `select("*")` in data queries with explicit column projections.

---

## 14. Status Report: 12 Key Areas

1. **12-Hour AM/PM Time:** Implemented cleanly in `src/lib/date-time.ts` via `formatTime12Hour` and `formatDateTimeKolkata`.
2. **QR Codes:** Functional; dynamically imports `qrcode` on the client and encodes clean `/scan/[kind]/[token]` gateway targets.
3. **`/c/[token]` Status:** Fully operational. If PIN is required, renders `ClientGate`. Valid sessions set an HMAC-signed cookie with a 15-minute window.
4. **Hero Enquiry Bar Dropdown:** Contains all 3 options (`wedding`, `birthday`, `function`); on mobile viewport, desktop bar is hidden and replaced by the "Plan your event" button.
5. **Dropdown Menus Background:** Fixed in `Select.tsx` with portalled rendering and explicit `bg-surface` (`#FFFFFF`).
6. **Color Scheme:** Active tokens use `--brand: #F42902`, `--ink: #16120E`, `--bg: #FDFDFF`, and `--lime: #C6F51C`.
7. **Contact Section Art:** `home-contact-art` uses pointer-events none and low opacity (0.28) to avoid interfering with inputs.
8. **Image Workflow:** Managed through `src/data/images.ts` and verified with `scripts/check-images.mjs`.
9. **Performance:** Critical routes avoid unnecessary rerenders; portal usage isolates modal backdrops from transformed headers.
10. **Admin Tablet/Mobile UX:** Safe area padding (`env(safe-area-inset-bottom)`) integrated into layout; action buttons float above bottom navigation.
11. **Security Posture / Anon Role:** Minimal surface area. Anon can only insert enquiries and read the public gallery.
12. **Tests & Migrations:** 36 Vitest tests passing; all 9 migrations structured with forced RLS and explicit grants.

---

## 15. Top 10 Project Risks

1. **Turbopack Compiler Incompatibility:** Next.js 16.4.2 exhibits occasional memory crashes with `@tailwindcss/turbopack` when processing complex CSS trees.
2. **In-Memory Rate Limiting Fallback:** If Postgres RPC fails, rate limiting fails closed, which could temporarily block submissions.
3. **Sub-Event Function Cascade Deletions:** Deleting a function cascades to line items; accidental admin deletion requires careful confirmation.
4. **PIN Brute-Force via Multiple IPs:** If an attacker rotates IP addresses, the IP-based rate limiter on PIN attempts could be bypassed unless token-level lockouts are enforced.
5. **Paise Overflow on Large Budgets:** Integer paise calculations must stay within JavaScript `Number.MAX_SAFE_INTEGER` (handled up to ₹90,000,000,000).
6. **Reverse Proxy Origin Mismatch:** In `/api/c/[token]/session`, strict `origin === request.url` checks could fail behind certain misconfigured SSL reverse proxies.
7. **Storage File Orphanage:** Deleting a design row in Postgres does not automatically delete the binary in Supabase storage without a background storage trigger.
8. **Client Link Session Expiry:** 15-minute session timeout may require clients to re-enter PINs frequently during extended review.
9. **Mobile Keyboard Viewport Resizing:** Fixed-position dialogs must accommodate mobile visual viewports when the on-screen keyboard opens.
10. **Single Admin User Lockout:** If TOTP MFA device is lost and backup codes are not configured, database intervention is required to reset `auth.mfa_factors`.

