# Auth Switch Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Google OAuth with email + license key activation (magic link via Resend) across backend + extension + marketing site, landing everything in one PR.

**Architecture:** Four account-origin flows (solo sub, Team/Enterprise admin bootstrap, workspace member add, lifetime grant) converge on one `activate` Edge Function that returns a JWT with the same shape as today's. Extension stores `{ email, key, deviceId }`, re-POSTs to `activate` on JWT refresh. Workspace keys are shared across N allowlisted emails; solo/lifetime keys are 1-to-1 with an email.

**Tech Stack:** Supabase Edge Functions (Deno + TypeScript), PostgreSQL migrations, React 19 + Vite (extension), Resend (email), Stripe (billing), WebdriverIO (e2e).

**Spec:** `docs/superpowers/specs/2026-04-23-auth-switch-design.md`

---

## File map

### Created

- `backend/supabase/migrations/0010_auth_switch.sql`
- `backend/supabase/functions/_shared/license-key.ts` + `.test.ts`
- `backend/supabase/functions/_shared/resend.ts` + `.test.ts`
- `backend/supabase/functions/_shared/email-templates.ts`
- `backend/supabase/functions/_shared/auth.ts` (+ `.test.ts`) — extracts JWT-from-Authorization-header helper
- `backend/supabase/functions/activate/index.ts` + `index.test.ts`
- `backend/supabase/functions/send-activation-email/index.ts` (internal helper, not deployed as HTTP endpoint — co-located module re-used by other functions)
- `backend/supabase/functions/admin-grant-lifetime/index.ts` + `index.test.ts`
- `backend/supabase/functions/workspace-add-members/index.ts` + `index.test.ts`
- `backend/supabase/functions/configure-workspace/index.ts` (renamed from create-workspace in behaviour, same URL path)
- `pages/welcome/` workspace — new full-tab page (mirrors `pages/onboarding/` scaffold)
- `pages/activate/` workspace — new full-tab page
- `pages/workspace-setup/` workspace — new full-tab page
- `marketing-site/activate.html`

### Modified

- `backend/supabase/functions/stripe-webhook/index.ts` — key generation + email dispatch, branches on plan tier
- `backend/supabase/functions/create-workspace/index.ts` — semantics shift to "configure placeholder" (update, not create)
- `backend/supabase/functions/entitlement/index.ts` — remove Google-token path; function stays deployed during grace window but new code calls `activate` instead
- `backend/supabase/functions/*` — any function that currently takes `googleAccessToken` in body: swap for `auth.ts` middleware reading JWT from Authorization header
- `chrome-extension/manifest.ts` — drop `identity` permission, add `web_accessible_resources` for activate/welcome/workspace-setup pages
- `chrome-extension/src/background/index.ts` — replace `setPanelBehavior` with action-click router; re-enable `onInstalled` welcome-tab open; extend `syncSidePanelVisibilityForTab`
- `pages/side-panel/src/SidePanel.tsx` — simplify `Gate` component (no sign-in/paywall/redeem views)
- `pages/side-panel/src/auth/useEntitlement.ts` — read email+key from storage, POST to `activate`
- `pages/options/src/...` — add members block, member list with status, revoke/resend buttons
- `marketing-site/pricing.html` — real pricing page replacing stub
- `marketing-site/success.html` — copy update

### Deleted

- `chrome-extension/src/background/google-oauth.ts`
- `pages/side-panel/src/auth/useGoogleSignIn.ts`
- `pages/side-panel/src/views/SignInView.tsx`
- `pages/side-panel/src/views/PaywallView.tsx`
- `pages/side-panel/src/views/RedeemKeyView.tsx`
- `pages/pricing/` (entire workspace)
- `backend/supabase/functions/redeem-key/`
- `backend/supabase/functions/workspace-invite/`
- `backend/supabase/functions/accept-invite/`
- `backend/supabase/functions/revoke-invite/`
- `backend/supabase/functions/list-workspace-invites/`

---

## Phase 1 — Database migration

### Task 1: Schema migration

**Files:**
- Create: `backend/supabase/migrations/0010_auth_switch.sql`

- [ ] **Step 1: Write the migration**

```sql
-- 0010_auth_switch.sql
-- Supports magic-link + license key auth replacing Google OAuth.
-- See docs/superpowers/specs/2026-04-23-auth-switch-design.md.

-- === license_keys widened to hold solo / workspace / lifetime keys ===
alter table public.license_keys
  add column seat_limit    int,
  add column workspace_id  uuid references public.workspaces(id) on delete cascade,
  add column owner_email   text references public.accounts(email),
  add column revoked_at    timestamptz;

create index license_keys_by_workspace on public.license_keys(workspace_id) where workspace_id is not null;
create index license_keys_by_owner     on public.license_keys(owner_email)  where owner_email is not null;
create index license_keys_active       on public.license_keys(key) where revoked_at is null;

-- === accounts gets a license_key pointer (nullable; null for workspace members) ===
alter table public.accounts
  add column license_key text references public.license_keys(key);

-- === workspace_members tracks activation timestamp ===
alter table public.workspace_members
  add column activated_at timestamptz;

-- === activation events audit + rate-limit ===
create table public.activation_events (
  id          uuid primary key default gen_random_uuid(),
  email       text not null,
  key         text,
  device_id   uuid,
  success     boolean not null,
  error_code  text,
  ip_hash     text,
  user_agent  text,
  created_at  timestamptz not null default now()
);

create index activation_events_by_email_time on public.activation_events(email, created_at desc);
create index activation_events_by_ip_time    on public.activation_events(ip_hash, created_at desc);

-- RLS parity with existing tables (service-role access only; no public policy needed)
alter table public.activation_events enable row level security;

comment on table public.activation_events is
  'Audit log for license-key activation attempts; used for rate-limit bucketing and ops visibility.';
comment on column public.license_keys.seat_limit is 'null for solo/lifetime; N for workspace keys.';
comment on column public.license_keys.workspace_id is 'set for workspace keys; null otherwise.';
comment on column public.license_keys.owner_email is 'billing/owner email; set for solo, lifetime, and workspace (= admin).';
comment on column public.license_keys.revoked_at is 'non-null = key no longer usable for new activations or JWT refresh.';
comment on column public.accounts.license_key is 'set for solo/lifetime accounts (1:1); null for workspace members (they resolve via workspace_members).';
comment on column public.workspace_members.activated_at is 'set by activate function on first successful activation; null = pending.';
```

- [ ] **Step 2: Apply to linked project**

Run: `supabase db push --linked`
Expected: `Applying migration 0010_auth_switch.sql... Finished supabase db push.`

- [ ] **Step 3: Verify schema**

Run:
```bash
SR=$(supabase projects api-keys --project-ref hbieoplhrwygajqripla | awk '/service_role/ {print $3}')
URL="https://hbieoplhrwygajqripla.supabase.co/rest/v1"
curl -s "$URL/activation_events?limit=0" -H "apikey: $SR" -H "Authorization: Bearer $SR" -D -
curl -s "$URL/license_keys?select=key,seat_limit,workspace_id,owner_email,revoked_at&limit=0" -H "apikey: $SR" -H "Authorization: Bearer $SR" -D -
```
Expected: both return `HTTP/2 200` with empty `[]` bodies — schema changes have been applied.

- [ ] **Step 4: Commit**

```bash
git add backend/supabase/migrations/0010_auth_switch.sql
git commit -m "feat(db): add auth-switch migration — license_keys columns, activation_events"
```

---

## Phase 2 — Shared backend utilities

### Task 2: License key generator

**Files:**
- Create: `backend/supabase/functions/_shared/license-key.ts`
- Create: `backend/supabase/functions/_shared/license-key.test.ts`

- [ ] **Step 1: Write failing tests**

```ts
// backend/supabase/functions/_shared/license-key.test.ts
import { assertEquals, assertMatch, assertNotEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { generateLicenseKey, normalizeLicenseKey } from './license-key.ts';

Deno.test('generateLicenseKey returns GL- prefix + 4 groups of 4 Crockford-base32 chars', () => {
  const k = generateLicenseKey();
  assertMatch(k, /^GL-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  // Crockford base32 excludes I, L, O, U for human readability.
  assertMatch(k.slice(3), /^[^ILOU]+$/);
});

Deno.test('generateLicenseKey produces unique values', () => {
  const a = generateLicenseKey();
  const b = generateLicenseKey();
  assertNotEquals(a, b);
});

Deno.test('normalizeLicenseKey uppercases and trims whitespace', () => {
  assertEquals(normalizeLicenseKey('  gl-xkp3-9w7r-n4zb-m2cy  '), 'GL-XKP3-9W7R-N4ZB-M2CY');
});

Deno.test('normalizeLicenseKey passes through already-normalized keys', () => {
  assertEquals(normalizeLicenseKey('GL-XKP3-9W7R-N4ZB-M2CY'), 'GL-XKP3-9W7R-N4ZB-M2CY');
});
```

- [ ] **Step 2: Run to verify failure**

Run: `cd backend/supabase/functions/_shared && deno test license-key.test.ts`
Expected: FAIL with "Module not found: license-key.ts".

- [ ] **Step 3: Implement**

```ts
// backend/supabase/functions/_shared/license-key.ts
// Crockford base32 alphabet without visually ambiguous chars (I, L, O, U).
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function generateLicenseKey(): string {
  const bytes = new Uint8Array(10); // 10 bytes → 16 base32 chars (5 bits per char)
  crypto.getRandomValues(bytes);

  let buf = '';
  let bits = 0;
  let acc = 0;
  for (const b of bytes) {
    acc = (acc << 8) | b;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      buf += ALPHABET[(acc >> bits) & 0x1f];
    }
  }
  if (bits > 0) buf += ALPHABET[(acc << (5 - bits)) & 0x1f];

  const chunks = [buf.slice(0, 4), buf.slice(4, 8), buf.slice(8, 12), buf.slice(12, 16)];
  return `GL-${chunks.join('-')}`;
}

export function normalizeLicenseKey(input: string): string {
  return input.trim().toUpperCase();
}
```

- [ ] **Step 4: Run tests to verify pass**

Run: `deno test backend/supabase/functions/_shared/license-key.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/supabase/functions/_shared/license-key.ts backend/supabase/functions/_shared/license-key.test.ts
git commit -m "feat(backend): add license-key generator + normalizer"
```

### Task 3: Resend sender helper

**Files:**
- Create: `backend/supabase/functions/_shared/resend.ts`
- Create: `backend/supabase/functions/_shared/resend.test.ts`

- [ ] **Step 1: Write failing tests**

```ts
// backend/supabase/functions/_shared/resend.test.ts
import { assertEquals, assertRejects } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { sendEmail } from './resend.ts';

Deno.test('sendEmail POSTs to Resend with bearer auth + JSON body', async () => {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (url, init) => {
    calls.push({ url: String(url), init: init as RequestInit });
    return Promise.resolve(new Response(JSON.stringify({ id: 'abc123' }), { status: 200 }));
  };

  try {
    Deno.env.set('RESEND_API_KEY', 'test-key');
    const id = await sendEmail({
      from: 'Glitches <glitches@studionope.nl>',
      to: 'x@y.com',
      subject: 'Hello',
      html: '<p>Hi</p>',
      text: 'Hi',
    });
    assertEquals(id, 'abc123');
    assertEquals(calls[0].url, 'https://api.resend.com/emails');
    assertEquals(calls[0].init.method, 'POST');
    const headers = new Headers(calls[0].init.headers);
    assertEquals(headers.get('authorization'), 'Bearer test-key');
    assertEquals(headers.get('content-type'), 'application/json');
    const body = JSON.parse(calls[0].init.body as string);
    assertEquals(body.from, 'Glitches <glitches@studionope.nl>');
    assertEquals(body.to, 'x@y.com');
    assertEquals(body.subject, 'Hello');
  } finally {
    globalThis.fetch = originalFetch;
    Deno.env.delete('RESEND_API_KEY');
  }
});

Deno.test('sendEmail throws on non-2xx response', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = () => Promise.resolve(new Response('{"message":"nope"}', { status: 400 }));
  try {
    Deno.env.set('RESEND_API_KEY', 'test-key');
    await assertRejects(
      () =>
        sendEmail({
          from: 'a@b.com',
          to: 'c@d.com',
          subject: 's',
          html: '<p>h</p>',
          text: 'h',
        }),
      Error,
      'resend_error',
    );
  } finally {
    globalThis.fetch = originalFetch;
    Deno.env.delete('RESEND_API_KEY');
  }
});

Deno.test('sendEmail throws when RESEND_API_KEY is missing', async () => {
  Deno.env.delete('RESEND_API_KEY');
  await assertRejects(
    () =>
      sendEmail({
        from: 'a@b.com',
        to: 'c@d.com',
        subject: 's',
        html: '<p>h</p>',
        text: 'h',
      }),
    Error,
    'missing_resend_api_key',
  );
});
```

- [ ] **Step 2: Run to verify failure**

Run: `deno test backend/supabase/functions/_shared/resend.test.ts`
Expected: FAIL module not found.

- [ ] **Step 3: Implement**

```ts
// backend/supabase/functions/_shared/resend.ts
export interface EmailPayload {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
}

export async function sendEmail(payload: EmailPayload): Promise<string> {
  const apiKey = Deno.env.get('RESEND_API_KEY');
  if (!apiKey) throw new Error('missing_resend_api_key');

  const body: Record<string, unknown> = {
    from: payload.from,
    to: payload.to,
    subject: payload.subject,
    html: payload.html,
    text: payload.text,
  };
  if (payload.replyTo) body.reply_to = payload.replyTo;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${apiKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`resend_error: ${res.status} ${detail}`);
  }
  const json = (await res.json()) as { id: string };
  return json.id;
}
```

- [ ] **Step 4: Run tests to verify pass**

Run: `deno test backend/supabase/functions/_shared/resend.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/supabase/functions/_shared/resend.ts backend/supabase/functions/_shared/resend.test.ts
git commit -m "feat(backend): add Resend sender helper"
```

### Task 4: Email templates

**Files:**
- Create: `backend/supabase/functions/_shared/email-templates.ts`

- [ ] **Step 1: Implement templates**

```ts
// backend/supabase/functions/_shared/email-templates.ts
// Three email templates: solo/lifetime activation, workspace admin bootstrap, workspace member invite.

const FROM = 'Glitches <glitches@studionope.nl>';
const MARKETING = () => Deno.env.get('MARKETING_SITE_URL') ?? 'https://glitches.studionope.nl';

type SoloCtx    = { type: 'solo' | 'lifetime' };
type BootstrapCtx = { type: 'workspace_admin_bootstrap' };
type MemberCtx    = { type: 'workspace_member'; workspaceName: string };
export type EmailContext = SoloCtx | BootstrapCtx | MemberCtx;

export interface BuildArgs {
  email: string;
  key: string;
  context: EmailContext;
}

export function buildActivationEmail(args: BuildArgs): { from: string; to: string; subject: string; html: string; text: string } {
  const activateUrl = `${MARKETING()}/activate?email=${encodeURIComponent(args.email)}&key=${encodeURIComponent(args.key)}`;
  const subject = subjectFor(args.context);
  const greeting = greetingFor(args.context);

  const html = `
<!doctype html><html><body style="font-family: -apple-system, system-ui, sans-serif; background: #fff; color: #111; padding: 24px;">
  <div style="max-width: 480px; margin: 0 auto;">
    <h1 style="font-size: 22px; margin: 0 0 16px;">${escapeHtml(greeting)}</h1>
    <p style="line-height: 1.5; margin: 0 0 24px;">${bodyCopyFor(args.context)}</p>
    <p><a href="${activateUrl}" style="display: inline-block; background: #111; color: #fff; padding: 12px 20px; border-radius: 8px; text-decoration: none; font-weight: 600;">Activate Glitches</a></p>
    <p style="margin-top: 32px; font-size: 13px; color: #666;">Or activate manually in the extension:</p>
    <pre style="font-family: ui-monospace, monospace; font-size: 13px; background: #f5f5f5; padding: 12px; border-radius: 6px; user-select: all;">Email: ${escapeHtml(args.email)}
Key:   ${escapeHtml(args.key)}</pre>
    <p style="margin-top: 32px; font-size: 12px; color: #999;">Need help? Reply to this email or contact <a href="mailto:support@studionope.nl" style="color: #999;">support@studionope.nl</a>.</p>
  </div>
</body></html>`.trim();

  const text = `${greeting}

${stripHtml(bodyCopyFor(args.context))}

Activate: ${activateUrl}

Or activate manually in the extension:
  Email: ${args.email}
  Key:   ${args.key}

Need help? Reply to this email or contact support@studionope.nl.`;

  return { from: FROM, to: args.email, subject, html, text };
}

function subjectFor(ctx: EmailContext): string {
  switch (ctx.type) {
    case 'solo':
    case 'lifetime':
      return 'Activate Glitches';
    case 'workspace_admin_bootstrap':
      return 'Your Glitches workspace is ready';
    case 'workspace_member':
      return `${ctx.workspaceName} invited you to Glitches`;
  }
}

function greetingFor(ctx: EmailContext): string {
  switch (ctx.type) {
    case 'solo':
    case 'lifetime':
      return 'Welcome to Glitches';
    case 'workspace_admin_bootstrap':
      return 'Your workspace is ready';
    case 'workspace_member':
      return `You've been invited to Glitches`;
  }
}

function bodyCopyFor(ctx: EmailContext): string {
  switch (ctx.type) {
    case 'solo':
      return 'Your 7-day free trial is active. Click below to activate the extension — it only takes a second.';
    case 'lifetime':
      return 'Your lifetime license is active. Click below to activate the extension.';
    case 'workspace_admin_bootstrap':
      return 'Thanks for subscribing. Click below to activate Glitches and set up your team workspace.';
    case 'workspace_member':
      return `${escapeHtml((ctx as MemberCtx).workspaceName)} added you as a member. Click below to activate the extension and start reporting issues.`;
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

function stripHtml(s: string): string {
  return s.replace(/<[^>]+>/g, '');
}
```

- [ ] **Step 2: Commit**

```bash
git add backend/supabase/functions/_shared/email-templates.ts
git commit -m "feat(backend): add activation email templates"
```

### Task 5: JWT-from-Authorization-header auth helper

**Files:**
- Create: `backend/supabase/functions/_shared/auth.ts`
- Create: `backend/supabase/functions/_shared/auth.test.ts`

- [ ] **Step 1: Write failing tests**

```ts
// backend/supabase/functions/_shared/auth.test.ts
import { assertEquals, assertRejects } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { signEntitlement } from './jwt.ts';
import { requireJwtCaller } from './auth.ts';

const SECRET = 'test-secret-long-enough-for-hs256-signing-abcdefgh';

const emptyWs = {
  workspace_id: null, workspace_role: null, workspace_plan_status: null,
  workspace_cloud_id: null, workspace_site_name: null, workspace_site_url: null,
  assigned_jira_project_key: null, assigned_jira_project_name: null, is_workspace_owner: false,
} as const;

Deno.test('requireJwtCaller parses Bearer token + returns claims', async () => {
  Deno.env.set('ENTITLEMENT_JWT_SECRET', SECRET);
  const token = await signEntitlement(
    { email: 'a@b.com', status: 'active', plan: 'solo', deviceId: 'd1', ...emptyWs },
    SECRET,
    60,
  );
  const req = new Request('https://x', { headers: { authorization: `Bearer ${token}` } });
  const claims = await requireJwtCaller(req);
  assertEquals(claims.email, 'a@b.com');
  Deno.env.delete('ENTITLEMENT_JWT_SECRET');
});

Deno.test('requireJwtCaller rejects missing header', async () => {
  Deno.env.set('ENTITLEMENT_JWT_SECRET', SECRET);
  await assertRejects(() => requireJwtCaller(new Request('https://x')), Error, 'missing_authorization');
  Deno.env.delete('ENTITLEMENT_JWT_SECRET');
});

Deno.test('requireJwtCaller rejects bad scheme', async () => {
  Deno.env.set('ENTITLEMENT_JWT_SECRET', SECRET);
  const req = new Request('https://x', { headers: { authorization: 'Basic abc' } });
  await assertRejects(() => requireJwtCaller(req), Error, 'missing_authorization');
  Deno.env.delete('ENTITLEMENT_JWT_SECRET');
});

Deno.test('requireJwtCaller rejects bad signature', async () => {
  Deno.env.set('ENTITLEMENT_JWT_SECRET', SECRET);
  const req = new Request('https://x', { headers: { authorization: 'Bearer bad.jwt.here' } });
  await assertRejects(() => requireJwtCaller(req), Error, 'invalid_jwt');
  Deno.env.delete('ENTITLEMENT_JWT_SECRET');
});
```

- [ ] **Step 2: Run to verify failure**

Run: `deno test backend/supabase/functions/_shared/auth.test.ts`
Expected: FAIL module not found.

- [ ] **Step 3: Implement**

```ts
// backend/supabase/functions/_shared/auth.ts
import { verifyEntitlement, type EntitlementClaims } from './jwt.ts';

export async function requireJwtCaller(req: Request): Promise<EntitlementClaims> {
  const header = req.headers.get('authorization') ?? '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) throw new Error('missing_authorization');

  const secret = Deno.env.get('ENTITLEMENT_JWT_SECRET');
  if (!secret) throw new Error('server_misconfig');

  try {
    return await verifyEntitlement(match[1], secret);
  } catch (e) {
    throw new Error('invalid_jwt: ' + (e instanceof Error ? e.message : String(e)));
  }
}
```

- [ ] **Step 4: Run to verify pass**

Run: `deno test backend/supabase/functions/_shared/auth.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/supabase/functions/_shared/auth.ts backend/supabase/functions/_shared/auth.test.ts
git commit -m "feat(backend): add JWT-from-Authorization-header caller helper"
```

---

## Phase 3 — `activate` Edge Function

### Task 6: send-activation-email helper (internal module)

**Files:**
- Create: `backend/supabase/functions/_shared/send-activation.ts`

- [ ] **Step 1: Implement**

```ts
// backend/supabase/functions/_shared/send-activation.ts
// Thin composition of email-templates + resend. Not an HTTP endpoint —
// invoked from stripe-webhook, workspace-add-members, admin-grant-lifetime.

import { buildActivationEmail, type EmailContext } from './email-templates.ts';
import { sendEmail } from './resend.ts';

export async function sendActivationEmail(args: {
  email: string;
  key: string;
  context: EmailContext;
}): Promise<string> {
  const payload = buildActivationEmail(args);
  return await sendEmail(payload);
}
```

- [ ] **Step 2: Commit**

```bash
git add backend/supabase/functions/_shared/send-activation.ts
git commit -m "feat(backend): add sendActivationEmail helper"
```

### Task 7: `activate` Edge Function — happy-path solo

**Files:**
- Create: `backend/supabase/functions/activate/index.ts`
- Create: `backend/supabase/functions/activate/index.test.ts`

- [ ] **Step 1: Write failing test for solo happy path**

```ts
// backend/supabase/functions/activate/index.test.ts
// Note: integration tests against a real Supabase project. Run with:
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE=... ENTITLEMENT_JWT_SECRET=... deno test --allow-env --allow-net index.test.ts
// Leaves test data in accounts/license_keys/devices/activation_events — clean up after.
import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { generateLicenseKey } from '../_shared/license-key.ts';

Deno.test({
  name: 'activate: solo key + matching email + new device → 200 with token',
  permissions: { env: true, net: true },
  async fn() {
    const supa = serviceClient();
    const email = `test-activate-${crypto.randomUUID()}@example.test`;
    const key = generateLicenseKey();
    const deviceId = crypto.randomUUID();

    await supa.from('accounts').insert({ email });
    await supa.from('license_keys').insert({ key, type: 'solo', owner_email: email });
    await supa.from('accounts').update({ license_key: key }).eq('email', email);

    try {
      const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/activate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, key, deviceId }),
      });
      assertEquals(res.status, 200);
      const json = await res.json();
      assertEquals(typeof json.token, 'string');
      assertEquals(json.claims.email, email);
      assertEquals(json.claims.status, 'none'); // no sub row created
      assertEquals(json.claims.deviceId, deviceId);

      const { data: devices } = await supa.from('devices').select('id').eq('account_email', email);
      assertEquals(devices?.length, 1);
    } finally {
      await supa.from('devices').delete().eq('account_email', email);
      await supa.from('license_keys').delete().eq('key', key);
      await supa.from('accounts').delete().eq('email', email);
      await supa.from('activation_events').delete().eq('email', email);
    }
  },
});
```

- [ ] **Step 2: Run to verify failure**

Run: `cd backend && supabase functions serve activate --no-verify-jwt` in one terminal, then in another `deno test backend/supabase/functions/activate/index.test.ts --allow-env --allow-net`.
Expected: test fails because `activate` endpoint returns 404 (not yet deployed).

- [ ] **Step 3: Implement activate (solo path only for now)**

```ts
// backend/supabase/functions/activate/index.ts
import { preflight, corsHeaders } from '../_shared/cors.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { signEntitlement, type EntitlementClaims } from '../_shared/jwt.ts';
import { normalizeLicenseKey } from '../_shared/license-key.ts';

const TOKEN_TTL_SECONDS = 24 * 60 * 60;
const DEVICE_CAP = 3;

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  let body: { email?: string; key?: string; deviceId?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }
  if (!body.email || !body.key || !body.deviceId) return json({ error: 'missing_fields' }, 400);

  const email = body.email.trim().toLowerCase();
  const key = normalizeLicenseKey(body.key);
  const deviceId = body.deviceId;

  const supa = serviceClient();

  // 1. Look up key
  const { data: keyRow } = await supa
    .from('license_keys')
    .select('key, type, workspace_id, owner_email, revoked_at, seat_limit')
    .eq('key', key)
    .maybeSingle();

  if (!keyRow) {
    await logEvent(supa, { email, key, deviceId, success: false, errorCode: 'invalid_key', req });
    return json({ error: 'invalid_key' }, 401);
  }
  if (keyRow.revoked_at) {
    await logEvent(supa, { email, key, deviceId, success: false, errorCode: 'key_revoked', req });
    return json({ error: 'key_revoked' }, 401);
  }

  // 2. Authorize email against key
  if (keyRow.type === 'solo' || keyRow.type === 'lifetime') {
    if (keyRow.owner_email !== email) {
      await logEvent(supa, { email, key, deviceId, success: false, errorCode: 'email_not_authorized', req });
      return json({ error: 'email_not_authorized' }, 403);
    }
  } else if (keyRow.type === 'workspace') {
    const { data: member } = await supa
      .from('workspace_members')
      .select('email, activated_at')
      .eq('workspace_id', keyRow.workspace_id)
      .eq('email', email)
      .maybeSingle();
    if (!member) {
      await logEvent(supa, { email, key, deviceId, success: false, errorCode: 'email_not_authorized', req });
      return json({ error: 'email_not_authorized' }, 403);
    }
    if (!member.activated_at) {
      await supa
        .from('workspace_members')
        .update({ activated_at: new Date().toISOString() })
        .eq('workspace_id', keyRow.workspace_id)
        .eq('email', email);
    }
  } else {
    return json({ error: 'unknown_key_type' }, 500);
  }

  // 3. Device registration (cap 3 per email)
  const { data: existingDevice } = await supa.from('devices').select('id').eq('id', deviceId).maybeSingle();
  if (existingDevice) {
    await supa.from('devices').update({ last_seen_at: new Date().toISOString() }).eq('id', deviceId);
  } else {
    const { count } = await supa
      .from('devices')
      .select('*', { count: 'exact', head: true })
      .eq('account_email', email);
    if ((count ?? 0) >= DEVICE_CAP) {
      const { data: list } = await supa
        .from('devices')
        .select('id, label, last_seen_at')
        .eq('account_email', email)
        .order('last_seen_at', { ascending: true });
      await logEvent(supa, { email, key, deviceId, success: false, errorCode: 'device_limit_exceeded', req });
      return json({ error: 'device_limit_exceeded', devices: list ?? [] }, 403);
    }
    const label = parseLabel(req.headers.get('user-agent') ?? 'unknown');
    await supa.from('devices').insert({ id: deviceId, account_email: email, label });
  }
  await supa.from('accounts').update({ last_seen_at: new Date().toISOString() }).eq('email', email);

  // 4. Mint JWT (full claims-resolution copied from entitlement)
  const claims = await resolveClaims(supa, { email, deviceId });
  const secret = Deno.env.get('ENTITLEMENT_JWT_SECRET');
  if (!secret) return json({ error: 'server_misconfig' }, 500);
  const token = await signEntitlement(claims, secret, TOKEN_TTL_SECONDS);

  await logEvent(supa, { email, key, deviceId, success: true, req });
  return json({ token, claims, expiresIn: TOKEN_TTL_SECONDS });
});

// claims resolution logic will be filled in by Task 8; stub returns minimal claims
async function resolveClaims(
  _supa: ReturnType<typeof serviceClient>,
  { email, deviceId }: { email: string; deviceId: string },
): Promise<EntitlementClaims> {
  return {
    email,
    status: 'none',
    plan: null,
    deviceId,
    workspace_id: null,
    workspace_role: null,
    workspace_plan_status: null,
    workspace_cloud_id: null,
    workspace_site_name: null,
    workspace_site_url: null,
    assigned_jira_project_key: null,
    assigned_jira_project_name: null,
    is_workspace_owner: false,
  };
}

async function logEvent(
  supa: ReturnType<typeof serviceClient>,
  args: { email: string; key?: string; deviceId?: string; success: boolean; errorCode?: string; req: Request },
) {
  const ipHash = await hashIp(args.req.headers.get('x-forwarded-for') ?? args.req.headers.get('cf-connecting-ip') ?? '');
  await supa.from('activation_events').insert({
    email: args.email,
    key: args.key ?? null,
    device_id: args.deviceId ?? null,
    success: args.success,
    error_code: args.errorCode ?? null,
    ip_hash: ipHash,
    user_agent: args.req.headers.get('user-agent') ?? null,
  });
}

async function hashIp(ip: string): Promise<string> {
  const enc = new TextEncoder().encode(ip);
  const buf = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function parseLabel(ua: string): string {
  const os = /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'Unknown';
  return `Chrome on ${os}`;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'content-type': 'application/json' } });
}
```

- [ ] **Step 4: Deploy + run test to verify pass**

Run:
```bash
supabase functions deploy activate --project-ref hbieoplhrwygajqripla
deno test backend/supabase/functions/activate/index.test.ts --allow-env --allow-net
```
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/supabase/functions/activate/
git commit -m "feat(backend): add activate Edge Function (solo happy path)"
```

### Task 8: Port full claims-resolution into activate

**Files:**
- Modify: `backend/supabase/functions/activate/index.ts`
- Create: `backend/supabase/functions/activate/claims.ts`

- [ ] **Step 1: Extract claims-resolution from existing entitlement function**

Copy the body of `entitlement/index.ts` lines 56-153 (subscription lookup, tier mapping, workspace context, Jira site resolution, final claims assembly) into a new file `claims.ts`, exported as `resolveClaims(supa, { email, deviceId })`. Keep behaviour identical.

```ts
// backend/supabase/functions/activate/claims.ts
import { type EntitlementClaims } from '../_shared/jwt.ts';
import { getCallerMembership } from '../_shared/workspaces.ts';
import { serviceClient } from '../_shared/supabase.ts';

type SubRow = {
  status: string;
  price_id: string;
  current_period_end: string | null;
  trial_end: string | null;
  cancel_at_period_end: boolean;
};

export async function resolveClaims(
  supa: ReturnType<typeof serviceClient>,
  { email, deviceId }: { email: string; deviceId: string },
): Promise<EntitlementClaims> {
  const { data: subs } = await supa
    .from('subscriptions')
    .select('status, price_id, current_period_end, trial_end, cancel_at_period_end')
    .eq('account_email', email);

  const subStatus = resolveStatus((subs ?? []) as SubRow[]);

  const tierByPriceId = new Map<string, 'solo' | 'team' | 'enterprise'>();
  const push = (tier: 'solo' | 'team' | 'enterprise', envKey: string) => {
    const id = Deno.env.get(envKey);
    if (id) tierByPriceId.set(id, tier);
  };
  push('solo', 'STRIPE_PRICE_SOLO_MONTHLY');
  push('solo', 'STRIPE_PRICE_SOLO_ANNUAL');
  push('team', 'STRIPE_PRICE_TEAM_MONTHLY');
  push('team', 'STRIPE_PRICE_TEAM_ANNUAL');
  push('enterprise', 'STRIPE_PRICE_ENTERPRISE_MONTHLY');
  push('enterprise', 'STRIPE_PRICE_ENTERPRISE_ANNUAL');

  const activeSub = (subs ?? []).find(
    s =>
      (s.status === 'active' || s.status === 'trialing') &&
      s.current_period_end &&
      new Date(s.current_period_end).getTime() > Date.now() &&
      tierByPriceId.has(s.price_id),
  );
  const activeSubTier = activeSub ? tierByPriceId.get(activeSub.price_id) ?? null : null;
  const hasWorkspacePlanSub = activeSubTier === 'team' || activeSubTier === 'enterprise';

  const { data: redeemedKey } = await supa
    .from('license_keys')
    .select('key, type')
    .eq('owner_email', email)
    .is('revoked_at', null)
    .in('type', ['lifetime'])
    .limit(1)
    .maybeSingle();

  const workspaceCtx = await getCallerMembership(supa, email);

  let workspaceIntegration: { cloud_id: string; site_name: string; site_url: string } | null = null;
  if (workspaceCtx) {
    const { data } = await supa
      .from('workspace_integrations')
      .select('cloud_id, site_name, site_url')
      .eq('workspace_id', workspaceCtx.workspace.id)
      .maybeSingle();
    workspaceIntegration = data ?? null;
  }

  let effectiveStatus: EntitlementClaims['status'] = 'none';
  let effectivePlan: EntitlementClaims['plan'] = null;

  if (workspaceCtx && workspaceCtx.workspace.plan_status !== 'canceled') {
    effectiveStatus = workspaceCtx.workspace.plan_status === 'past_due' ? 'active' : workspaceCtx.workspace.plan_status;
    effectivePlan = (workspaceCtx.workspace.plan_tier as 'team' | 'enterprise' | 'agency') ?? 'team';
  } else if (hasWorkspacePlanSub) {
    effectiveStatus = subStatus;
    effectivePlan = activeSubTier;
  } else if (activeSubTier === 'solo') {
    effectiveStatus = subStatus;
    effectivePlan = 'solo';
  } else if (subStatus !== 'none') {
    effectiveStatus = subStatus;
    effectivePlan = 'solo';
  } else if (redeemedKey) {
    effectiveStatus = 'active';
    effectivePlan = 'key';
  }

  return {
    email,
    status: effectiveStatus,
    plan: effectivePlan,
    deviceId,
    workspace_id: workspaceCtx?.workspace.id ?? null,
    workspace_role: workspaceCtx?.member.role ?? null,
    workspace_plan_status: workspaceCtx?.workspace.plan_status ?? null,
    workspace_cloud_id: workspaceIntegration?.cloud_id ?? null,
    workspace_site_name: workspaceIntegration?.site_name ?? null,
    workspace_site_url: workspaceIntegration?.site_url ?? null,
    assigned_jira_project_key: workspaceCtx?.member.assigned_jira_project_key ?? null,
    assigned_jira_project_name: workspaceCtx?.member.assigned_jira_project_name ?? null,
    is_workspace_owner: workspaceCtx ? workspaceCtx.workspace.owner_email === email : false,
  };
}

function resolveStatus(subs: SubRow[]): EntitlementClaims['status'] {
  const now = Date.now();
  const active = subs.find(
    s =>
      (s.status === 'active' || s.status === 'trialing') &&
      s.current_period_end &&
      new Date(s.current_period_end).getTime() > now,
  );
  if (!active) return 'none';
  if (active.status === 'trialing') return 'trialing';
  return 'active';
}
```

- [ ] **Step 2: Replace the stub in `activate/index.ts`**

In `activate/index.ts`, replace the stub `resolveClaims` function with:

```ts
import { resolveClaims } from './claims.ts';
```
(and delete the inline stub function)

- [ ] **Step 3: Add workspace-member integration test**

Append to `backend/supabase/functions/activate/index.test.ts`:

```ts
Deno.test({
  name: 'activate: workspace key + allowlisted email → 200 with workspace claims + activated_at set',
  permissions: { env: true, net: true },
  async fn() {
    const supa = serviceClient();
    const adminEmail = `admin-${crypto.randomUUID()}@example.test`;
    const memberEmail = `member-${crypto.randomUUID()}@example.test`;
    const key = generateLicenseKey();
    const deviceId = crypto.randomUUID();

    await supa.from('accounts').insert([{ email: adminEmail }, { email: memberEmail }]);
    const { data: ws } = await supa
      .from('workspaces')
      .insert({ name: 'Test WS', owner_email: adminEmail, plan_tier: 'team', plan_status: 'trialing', seat_limit: 10 })
      .select('id')
      .single();
    await supa.from('license_keys').insert({ key, type: 'workspace', workspace_id: ws!.id, owner_email: adminEmail, seat_limit: 10 });
    await supa.from('workspace_members').insert({ workspace_id: ws!.id, email: memberEmail, role: 'employee' });

    try {
      const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/activate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: memberEmail, key, deviceId }),
      });
      assertEquals(res.status, 200);
      const json = await res.json();
      assertEquals(json.claims.workspace_id, ws!.id);
      assertEquals(json.claims.workspace_role, 'employee');

      const { data: m } = await supa
        .from('workspace_members')
        .select('activated_at')
        .eq('workspace_id', ws!.id)
        .eq('email', memberEmail)
        .single();
      assertEquals(typeof m?.activated_at, 'string');
    } finally {
      await supa.from('devices').delete().eq('account_email', memberEmail);
      await supa.from('workspace_members').delete().eq('workspace_id', ws!.id);
      await supa.from('license_keys').delete().eq('key', key);
      await supa.from('workspaces').delete().eq('id', ws!.id);
      await supa.from('accounts').delete().in('email', [adminEmail, memberEmail]);
      await supa.from('activation_events').delete().in('email', [adminEmail, memberEmail]);
    }
  },
});

Deno.test({
  name: 'activate: wrong email for solo key → 403 email_not_authorized',
  permissions: { env: true, net: true },
  async fn() {
    const supa = serviceClient();
    const email = `owner-${crypto.randomUUID()}@example.test`;
    const key = generateLicenseKey();
    await supa.from('accounts').insert({ email });
    await supa.from('license_keys').insert({ key, type: 'solo', owner_email: email });
    try {
      const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/activate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'wrong@example.test', key, deviceId: crypto.randomUUID() }),
      });
      assertEquals(res.status, 403);
      assertEquals((await res.json()).error, 'email_not_authorized');
    } finally {
      await supa.from('license_keys').delete().eq('key', key);
      await supa.from('accounts').delete().eq('email', email);
      await supa.from('activation_events').delete().in('email', [email, 'wrong@example.test']);
    }
  },
});
```

- [ ] **Step 4: Redeploy + run**

Run:
```bash
supabase functions deploy activate --project-ref hbieoplhrwygajqripla
deno test backend/supabase/functions/activate/index.test.ts --allow-env --allow-net
```
Expected: all 3 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/supabase/functions/activate/
git commit -m "feat(backend): port full claims resolution into activate, cover workspace + error paths"
```

---

## Phase 4 — stripe-webhook rewrite

### Task 9: Stripe-webhook — mint solo keys + email on subscription.created

**Files:**
- Modify: `backend/supabase/functions/stripe-webhook/index.ts`

- [ ] **Step 1: Add solo-plan branch**

Inside the `event.type === 'customer.subscription.created'` branch (after the existing `subscriptions.upsert`), add:

```ts
import { generateLicenseKey } from '../_shared/license-key.ts';
import { sendActivationEmail } from '../_shared/send-activation.ts';

// ... inside the subscription.created handler, after existing upserts:

if (event.type === 'customer.subscription.created') {
  const priceId = sub.items.data[0]?.price.id;
  const workspacePriceIds = [
    Deno.env.get('STRIPE_PRICE_TEAM_MONTHLY'),
    Deno.env.get('STRIPE_PRICE_TEAM_ANNUAL'),
    Deno.env.get('STRIPE_PRICE_ENTERPRISE_MONTHLY'),
    Deno.env.get('STRIPE_PRICE_ENTERPRISE_ANNUAL'),
  ].filter((x): x is string => !!x);
  const isWorkspacePlan = priceId && workspacePriceIds.includes(priceId);

  if (!isWorkspacePlan) {
    // Solo plan: idempotent key generation — don't mint if one already exists
    const { data: existing } = await supa
      .from('license_keys')
      .select('key')
      .eq('owner_email', ownerEmail)
      .eq('type', 'solo')
      .is('revoked_at', null)
      .maybeSingle();

    let key = existing?.key;
    if (!key) {
      key = generateLicenseKey();
      await supa.from('license_keys').insert({ key, type: 'solo', owner_email: ownerEmail });
      await supa.from('accounts').update({ license_key: key }).eq('email', ownerEmail);
      try {
        await sendActivationEmail({ email: ownerEmail, key, context: { type: 'solo' } });
      } catch (e) {
        console.error('send_activation_failed', ownerEmail, e);
        // Don't fail the webhook; Stripe will retry if we return non-200
      }
    }
  }
}
```

- [ ] **Step 2: Deploy + trigger test event**

Run:
```bash
supabase functions deploy stripe-webhook --project-ref hbieoplhrwygajqripla
stripe trigger customer.subscription.created --add checkout_session:customer_email=test-$(date +%s)@example.test
```
Expected: Stripe CLI shows `event sent successfully`. Verify in Supabase logs that the function received the event and logged no errors.

- [ ] **Step 3: Verify DB state**

Run:
```bash
SR=$(supabase projects api-keys --project-ref hbieoplhrwygajqripla | awk '/service_role/ {print $3}')
URL="https://hbieoplhrwygajqripla.supabase.co/rest/v1"
curl -s "$URL/license_keys?type=eq.solo&order=created_at.desc&limit=1" -H "apikey: $SR" -H "Authorization: Bearer $SR"
```
Expected: one row with a `GL-` prefixed key, non-null `owner_email` matching the test email.

- [ ] **Step 4: Commit**

```bash
git add backend/supabase/functions/stripe-webhook/index.ts
git commit -m "feat(backend): mint solo license key + send activation email on subscription.created"
```

### Task 10: Stripe-webhook — workspace creation + key minting

**Files:**
- Modify: `backend/supabase/functions/stripe-webhook/index.ts`

- [ ] **Step 1: Add workspace-plan branch**

Extend the `subscription.created` handler:

```ts
if (isWorkspacePlan) {
  const seatLimit = priceId.includes('TEAM') ? 10 : 25; // align with create-workspace/index.ts tier table
  const planTier: 'team' | 'enterprise' =
    priceId === Deno.env.get('STRIPE_PRICE_TEAM_MONTHLY') || priceId === Deno.env.get('STRIPE_PRICE_TEAM_ANNUAL')
      ? 'team'
      : 'enterprise';

  // Idempotent workspace upsert by stripe_customer_id
  const { data: existingWs } = await supa
    .from('workspaces')
    .select('id')
    .eq('stripe_customer_id', sub.customer as string)
    .is('deleted_at', null)
    .maybeSingle();

  let workspaceId = existingWs?.id;
  if (!workspaceId) {
    const { data: ws } = await supa
      .from('workspaces')
      .insert({
        name: `${ownerEmail}'s workspace`,
        owner_email: ownerEmail,
        plan_tier: planTier,
        plan_status: sub.status,
        seat_limit: seatLimit,
        stripe_customer_id: sub.customer as string,
      })
      .select('id')
      .single();
    workspaceId = ws!.id;
    await supa.from('workspace_members').insert({ workspace_id: workspaceId, email: ownerEmail, role: 'admin' });
  }

  // Idempotent key generation
  const { data: existingKey } = await supa
    .from('license_keys')
    .select('key')
    .eq('workspace_id', workspaceId)
    .is('revoked_at', null)
    .maybeSingle();

  if (!existingKey) {
    const key = generateLicenseKey();
    await supa.from('license_keys').insert({
      key,
      type: 'workspace',
      workspace_id: workspaceId,
      owner_email: ownerEmail,
      seat_limit: seatLimit,
    });
    try {
      await sendActivationEmail({
        email: ownerEmail,
        key,
        context: { type: 'workspace_admin_bootstrap' },
      });
    } catch (e) {
      console.error('send_activation_failed', ownerEmail, e);
    }
  }
}
```

- [ ] **Step 2: Deploy + trigger team-plan test event**

Run:
```bash
supabase functions deploy stripe-webhook --project-ref hbieoplhrwygajqripla

# Use the test-mode Team monthly price
TEAM_PRICE=$(stripe prices list --limit 50 --active -d "product:name~Team" 2>/dev/null | awk '/^  "id":/ {print $2; exit}' | tr -d '",')
stripe trigger customer.subscription.created --add price=$TEAM_PRICE --add checkout_session:customer_email=team-$(date +%s)@example.test
```
Expected: event sent, no errors in function logs.

- [ ] **Step 3: Verify workspace + key creation**

Run:
```bash
curl -s "$URL/workspaces?order=created_at.desc&limit=1" -H "apikey: $SR" -H "Authorization: Bearer $SR" | jq
curl -s "$URL/license_keys?type=eq.workspace&order=created_at.desc&limit=1" -H "apikey: $SR" -H "Authorization: Bearer $SR" | jq
curl -s "$URL/workspace_members?role=eq.admin&order=joined_at.desc&limit=1" -H "apikey: $SR" -H "Authorization: Bearer $SR" | jq
```
Expected: one row in each table, all linked by `workspace_id`.

- [ ] **Step 4: Commit**

```bash
git add backend/supabase/functions/stripe-webhook/index.ts
git commit -m "feat(backend): create workspace + mint workspace key on team/enterprise subscription.created"
```

### Task 11: Stripe-webhook — revoke keys on subscription.deleted

**Files:**
- Modify: `backend/supabase/functions/stripe-webhook/index.ts`

- [ ] **Step 1: Extend subscription.deleted branch**

Inside the existing handler block for `subscription.deleted`:

```ts
if (event.type === 'customer.subscription.deleted') {
  // Revoke the matching license key
  if (changedIsWorkspacePlan) {
    // Workspace plan: revoke via workspace_id
    const { data: ownedWs } = await supa
      .from('workspaces')
      .select('id')
      .eq('stripe_customer_id', sub.customer as string)
      .is('deleted_at', null)
      .maybeSingle();
    if (ownedWs) {
      await supa
        .from('license_keys')
        .update({ revoked_at: new Date().toISOString() })
        .eq('workspace_id', ownedWs.id)
        .is('revoked_at', null);
    }
  } else {
    // Solo plan: revoke via owner_email
    await supa
      .from('license_keys')
      .update({ revoked_at: new Date().toISOString() })
      .eq('owner_email', ownerEmail)
      .eq('type', 'solo')
      .is('revoked_at', null);
  }
}
```

- [ ] **Step 2: Deploy**

Run: `supabase functions deploy stripe-webhook --project-ref hbieoplhrwygajqripla`

- [ ] **Step 3: Manual check via Stripe CLI**

Run:
```bash
# Cancel a previously-created test subscription — replace with a real test sub id
stripe subscriptions cancel <sub_test_id>
```
Expected: in DB, the matching `license_keys.revoked_at` is non-null.

- [ ] **Step 4: Commit**

```bash
git add backend/supabase/functions/stripe-webhook/index.ts
git commit -m "feat(backend): revoke license keys on subscription.deleted"
```

---

## Phase 5 — Other Edge Functions

### Task 12: `admin-grant-lifetime`

**Files:**
- Create: `backend/supabase/functions/admin-grant-lifetime/index.ts`

- [ ] **Step 1: Implement**

```ts
// backend/supabase/functions/admin-grant-lifetime/index.ts
import { preflight, corsHeaders } from '../_shared/cors.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { requireJwtCaller } from '../_shared/auth.ts';
import { generateLicenseKey } from '../_shared/license-key.ts';
import { sendActivationEmail } from '../_shared/send-activation.ts';

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  let caller;
  try {
    caller = await requireJwtCaller(req);
  } catch (e) {
    return json({ error: 'unauthorized', detail: String(e) }, 401);
  }

  const allowlist = (Deno.env.get('SUPER_ADMIN_EMAILS') ?? '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  if (!allowlist.includes(caller.email.toLowerCase())) return json({ error: 'forbidden' }, 403);

  let body: { email?: string; note?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }
  if (!body.email) return json({ error: 'missing_email' }, 400);
  const email = body.email.trim().toLowerCase();

  const supa = serviceClient();

  // Idempotent: if active lifetime key already exists for this email, return it instead of creating a new one
  const { data: existing } = await supa
    .from('license_keys')
    .select('key')
    .eq('owner_email', email)
    .eq('type', 'lifetime')
    .is('revoked_at', null)
    .maybeSingle();

  let key = existing?.key;
  if (!key) {
    key = generateLicenseKey();
    await supa.from('accounts').upsert({ email });
    await supa.from('license_keys').insert({ key, type: 'lifetime', owner_email: email, note: body.note ?? null });
    await supa.from('accounts').update({ license_key: key }).eq('email', email);
  }

  try {
    await sendActivationEmail({ email, key, context: { type: 'lifetime' } });
  } catch (e) {
    console.error('send_activation_failed', email, e);
    return json({ ok: true, key, warning: 'key_issued_but_email_failed' });
  }
  return json({ ok: true, key });
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'content-type': 'application/json' } });
}
```

- [ ] **Step 2: Deploy**

Run:
```bash
supabase functions deploy admin-grant-lifetime --project-ref hbieoplhrwygajqripla
supabase secrets set --project-ref hbieoplhrwygajqripla SUPER_ADMIN_EMAILS=bas@studionope.nl,tijs@studionope.nl
```

- [ ] **Step 3: Manual smoke test**

After you've activated yourself at bas@studionope.nl (so you have an entitlement JWT), grab that JWT and:
```bash
JWT=<your-jwt>
curl -s -X POST "https://hbieoplhrwygajqripla.supabase.co/functions/v1/admin-grant-lifetime" \
  -H "Authorization: Bearer $JWT" -H "Content-Type: application/json" \
  -d '{"email":"lifetime-test-'$(date +%s)'@example.test"}'
```
Expected: `{"ok":true,"key":"GL-..."}`. Email should arrive at that test address (or bounce, which is fine for a test domain).

- [ ] **Step 4: Commit**

```bash
git add backend/supabase/functions/admin-grant-lifetime/
git commit -m "feat(backend): add admin-grant-lifetime Edge Function"
```

### Task 13: `workspace-add-members` (replaces workspace-invite)

**Files:**
- Create: `backend/supabase/functions/workspace-add-members/index.ts`

- [ ] **Step 1: Implement**

```ts
// backend/supabase/functions/workspace-add-members/index.ts
import { preflight, corsHeaders } from '../_shared/cors.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { requireJwtCaller } from '../_shared/auth.ts';
import { sendActivationEmail } from '../_shared/send-activation.ts';

type Role = 'employee' | 'client';
interface MemberInput {
  email: string;
  role: Role;
  assignedJiraProjectKey?: string;
  assignedJiraProjectName?: string;
}
interface ResultRow {
  email: string;
  status: 'added' | 'already_member' | 'seat_limit' | 'invalid_role' | 'error';
  error?: string;
}

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  let caller;
  try {
    caller = await requireJwtCaller(req);
  } catch (e) {
    return json({ error: 'unauthorized', detail: String(e) }, 401);
  }
  if (caller.workspace_role !== 'admin') return json({ error: 'forbidden' }, 403);

  let body: { workspaceId?: string; members?: MemberInput[] };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }
  if (!body.workspaceId || !Array.isArray(body.members) || body.members.length === 0) {
    return json({ error: 'missing_fields' }, 400);
  }
  if (caller.workspace_id !== body.workspaceId) return json({ error: 'forbidden' }, 403);

  const supa = serviceClient();

  const { data: ws } = await supa
    .from('workspaces')
    .select('id, seat_limit, name')
    .eq('id', body.workspaceId)
    .is('deleted_at', null)
    .single();
  if (!ws) return json({ error: 'workspace_not_found' }, 404);

  const { data: keyRow } = await supa
    .from('license_keys')
    .select('key')
    .eq('workspace_id', ws.id)
    .is('revoked_at', null)
    .maybeSingle();
  if (!keyRow) return json({ error: 'no_active_workspace_key' }, 500);

  const { count: currentCount } = await supa
    .from('workspace_members')
    .select('*', { count: 'exact', head: true })
    .eq('workspace_id', ws.id);
  let seatsUsed = currentCount ?? 0;

  const results: ResultRow[] = [];

  for (const m of body.members) {
    const email = m.email.trim().toLowerCase();
    if (!email || (m.role !== 'employee' && m.role !== 'client')) {
      results.push({ email, status: 'invalid_role' });
      continue;
    }
    if (m.role === 'client' && !m.assignedJiraProjectKey) {
      results.push({ email, status: 'error', error: 'client_role_requires_jira_project' });
      continue;
    }

    const { data: exists } = await supa
      .from('workspace_members')
      .select('email')
      .eq('workspace_id', ws.id)
      .eq('email', email)
      .maybeSingle();
    if (exists) {
      results.push({ email, status: 'already_member' });
      continue;
    }
    if (seatsUsed >= ws.seat_limit) {
      results.push({ email, status: 'seat_limit' });
      continue;
    }

    await supa.from('accounts').upsert({ email });
    const { error: insertErr } = await supa.from('workspace_members').insert({
      workspace_id: ws.id,
      email,
      role: m.role,
      assigned_jira_project_key: m.assignedJiraProjectKey ?? null,
      assigned_jira_project_name: m.assignedJiraProjectName ?? null,
    });
    if (insertErr) {
      results.push({ email, status: 'error', error: insertErr.message });
      continue;
    }
    seatsUsed++;

    try {
      await sendActivationEmail({
        email,
        key: keyRow.key,
        context: { type: 'workspace_member', workspaceName: ws.name },
      });
      results.push({ email, status: 'added' });
    } catch (e) {
      results.push({ email, status: 'error', error: `email_failed: ${String(e)}` });
    }
  }

  return json({ results, seatsUsed, seatLimit: ws.seat_limit });
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'content-type': 'application/json' } });
}
```

- [ ] **Step 2: Deploy**

Run: `supabase functions deploy workspace-add-members --project-ref hbieoplhrwygajqripla`

- [ ] **Step 3: Commit**

```bash
git add backend/supabase/functions/workspace-add-members/
git commit -m "feat(backend): add workspace-add-members (replaces workspace-invite)"
```

### Task 14: `configure-workspace` (replaces create-workspace semantics)

**Files:**
- Modify: `backend/supabase/functions/create-workspace/index.ts`

- [ ] **Step 1: Rewrite in place**

Replace the file body with:

```ts
// backend/supabase/functions/create-workspace/index.ts
// Renamed semantically to "configure-workspace" — URL path stays /functions/v1/create-workspace
// for backward compat. Updates the placeholder workspace created by stripe-webhook.
//
// Input:  { name, cloudId, siteName, siteUrl }  (JWT in Authorization header)
// Output: { ok: true, workspace }

import { preflight } from '../_shared/cors.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { requireJwtCaller } from '../_shared/auth.ts';
import { errorResponse, json } from '../_shared/http.ts';
import { WorkspaceError } from '../_shared/workspaces.ts';

interface Body {
  name?: string;
  cloudId?: string;
  siteName?: string;
  siteUrl?: string;
}

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  try {
    const caller = await requireJwtCaller(req);
    if (!caller.workspace_id || !caller.is_workspace_owner) {
      throw new WorkspaceError('forbidden', 403);
    }

    const body = (await req.json().catch(() => null)) as Body | null;
    if (!body?.name || !body.cloudId || !body.siteName || !body.siteUrl) {
      throw new WorkspaceError('missing_fields', 400);
    }

    const supa = serviceClient();

    const { data: integration } = await supa
      .from('workspace_integrations')
      .select('workspace_id')
      .eq('workspace_id', caller.workspace_id)
      .maybeSingle();
    if (integration) throw new WorkspaceError('already_configured', 409);

    const { data: ws, error: wsErr } = await supa
      .from('workspaces')
      .update({ name: body.name.trim().slice(0, 120) })
      .eq('id', caller.workspace_id)
      .select('*')
      .single();
    if (wsErr || !ws) throw new WorkspaceError('db_error', 500, wsErr?.message ?? 'workspace_update_failed');

    const { error: intErr } = await supa.from('workspace_integrations').insert({
      workspace_id: caller.workspace_id,
      cloud_id: body.cloudId,
      site_name: body.siteName,
      site_url: body.siteUrl,
      connected_by_email: caller.email,
    });
    if (intErr) throw new WorkspaceError('db_error', 500, intErr.message);

    return json({ ok: true, workspace: ws });
  } catch (err) {
    return errorResponse(err);
  }
});
```

- [ ] **Step 2: Deploy**

Run: `supabase functions deploy create-workspace --project-ref hbieoplhrwygajqripla`

- [ ] **Step 3: Commit**

```bash
git add backend/supabase/functions/create-workspace/
git commit -m "refactor(backend): create-workspace → configure-workspace semantics (update placeholder, not create)"
```

### Task 15: Swap Google-token body param for JWT auth in remaining functions

**Files:**
- Modify: `backend/supabase/functions/list-devices/index.ts`
- Modify: `backend/supabase/functions/remove-device/index.ts`
- Modify: `backend/supabase/functions/delete-workspace/index.ts`
- Modify: `backend/supabase/functions/transfer-ownership/index.ts`
- Modify: `backend/supabase/functions/workspace-config/index.ts`
- Modify: `backend/supabase/functions/update-member/index.ts`
- Modify: `backend/supabase/functions/remove-member/index.ts`
- Modify: `backend/supabase/functions/list-workspace-members/index.ts`
- Modify: `backend/supabase/functions/jira-oauth-exchange/index.ts`
- Modify: `backend/supabase/functions/connect-workspace-jira/index.ts`
- Modify: `backend/supabase/functions/disconnect-workspace-jira/index.ts`

- [ ] **Step 1: Audit**

Run: `grep -l "verifyGoogleAccessToken\|googleAccessToken" backend/supabase/functions --include='*.ts' -r`
This lists every file that still accepts a Google token. For each file in the output (skip the ones being deleted — `entitlement`, `redeem-key`, `workspace-invite`, `accept-invite`, `revoke-invite`, `list-workspace-invites`), apply Step 2.

- [ ] **Step 2: For each function, replace Google-token lookup with JWT caller**

Pattern change in every file:

```ts
// BEFORE
import { verifyGoogleAccessToken } from '../_shared/google.ts';
// ...
const { email } = await verifyGoogleAccessToken(body.googleAccessToken);

// AFTER
import { requireJwtCaller } from '../_shared/auth.ts';
// ...
const caller = await requireJwtCaller(req);
const email = caller.email;
```

Remove `googleAccessToken` from the body-validation checks and the function's input-type interface.

- [ ] **Step 3: Deploy all affected functions**

Run:
```bash
for fn in list-devices remove-device delete-workspace transfer-ownership workspace-config update-member remove-member list-workspace-members jira-oauth-exchange connect-workspace-jira disconnect-workspace-jira; do
  supabase functions deploy $fn --project-ref hbieoplhrwygajqripla
done
```
Expected: all deploy with no errors.

- [ ] **Step 4: Commit**

```bash
git add backend/supabase/functions/
git commit -m "refactor(backend): swap Google-token body param for JWT caller in remaining functions"
```

---

## Phase 6 — Extension: welcome + activate pages

### Task 16: Scaffold `pages/welcome/`

**Files:**
- Create: `pages/welcome/` (copy scaffold from `pages/onboarding/`)
- Modify: `pnpm-workspace.yaml` / `turbo.json` if new package path needs registering

- [ ] **Step 1: Copy onboarding scaffold as baseline**

```bash
cp -r pages/onboarding pages/welcome
```

- [ ] **Step 2: Rename package in package.json**

Edit `pages/welcome/package.json`:
- Rename `"name": "@extension/onboarding"` → `"name": "@extension/welcome"`
- Adjust any onboarding-specific dev scripts

- [ ] **Step 3: Rename entry + main component**

- Rename `pages/welcome/src/OnboardingApp.tsx` → `pages/welcome/src/WelcomeApp.tsx`
- Update `pages/welcome/src/index.tsx` import

- [ ] **Step 4: Strip onboarding-specific content**

Replace `WelcomeApp.tsx` body with a minimal scaffold:

```tsx
// pages/welcome/src/WelcomeApp.tsx
export default function WelcomeApp() {
  return (
    <main style={{ padding: 48, fontFamily: '-apple-system, system-ui, sans-serif' }}>
      <h1>Welcome to Glitches</h1>
      <p>(UI implemented in next task)</p>
    </main>
  );
}
```

- [ ] **Step 5: Build verification**

Run: `pnpm build`
Expected: `welcome/index.html` appears in `dist/`. No type errors.

- [ ] **Step 6: Commit**

```bash
git add pages/welcome/ pnpm-workspace.yaml turbo.json
git commit -m "feat(extension): scaffold pages/welcome workspace"
```

### Task 17: Implement welcome UI with primary + secondary CTA

**Files:**
- Modify: `pages/welcome/src/WelcomeApp.tsx`
- Create: `pages/welcome/src/ActivationForm.tsx`

- [ ] **Step 1: Implement WelcomeApp**

```tsx
// pages/welcome/src/WelcomeApp.tsx
import { useState } from 'react';
import ActivationForm from './ActivationForm';

export default function WelcomeApp() {
  const [mode, setMode] = useState<'landing' | 'activate'>('landing');

  return (
    <main style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 48,
      fontFamily: '-apple-system, system-ui, sans-serif',
      background: '#0a0a0a',
      color: '#fafafa',
    }}>
      <div style={{ maxWidth: 560, width: '100%', textAlign: 'center' }}>
        <h1 style={{ fontSize: 48, margin: '0 0 16px', fontWeight: 600, lineHeight: 1.1 }}>Welcome to Glitches</h1>
        <p style={{ fontSize: 18, margin: '0 0 48px', color: '#a3a3a3', lineHeight: 1.5 }}>
          Ship better bug reports. Capture annotated screenshots, record screen videos, and open GitHub issues without
          leaving the tab.
        </p>

        {mode === 'landing' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, alignItems: 'center' }}>
            <a
              href="https://glitches.studionope.nl/pricing"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-block',
                background: '#fafafa',
                color: '#0a0a0a',
                padding: '16px 32px',
                borderRadius: 12,
                textDecoration: 'none',
                fontSize: 16,
                fontWeight: 600,
                minWidth: 240,
              }}>
              See plans →
            </a>
            <button
              onClick={() => setMode('activate')}
              style={{
                background: 'transparent',
                color: '#fafafa',
                padding: '16px 32px',
                borderRadius: 12,
                border: '1px solid #404040',
                fontSize: 16,
                fontWeight: 500,
                cursor: 'pointer',
                minWidth: 240,
              }}>
              I have a license key
            </button>
          </div>
        ) : (
          <ActivationForm onBack={() => setMode('landing')} />
        )}
      </div>
    </main>
  );
}
```

- [ ] **Step 2: Implement ActivationForm (shared with activate.html page)**

```tsx
// pages/welcome/src/ActivationForm.tsx
import { useState } from 'react';

const ENDPOINT = 'https://hbieoplhrwygajqripla.supabase.co/functions/v1/activate';

export default function ActivationForm({ onBack }: { onBack: () => void }) {
  const [email, setEmail] = useState('');
  const [key, setKey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setSubmitting(true);
    setError(null);
    try {
      const deviceId = await getOrCreateDeviceId();
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), key: key.trim(), deviceId }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(friendlyError(json.error ?? 'unknown_error'));
        return;
      }

      await chrome.storage.local.set({
        'auth.email': email.trim().toLowerCase(),
        'auth.key': key.trim().toUpperCase(),
        'auth.deviceId': deviceId,
        'auth.jwt': json.token,
        'auth.entitlementCache': { claims: json.claims, expiresAt: Date.now() + json.expiresIn * 1000 },
      });

      // Route based on claims
      const { onboardingCompleted } = await chrome.storage.local.get('onboardingCompleted');
      const needsWorkspaceSetup = json.claims.is_workspace_owner && !json.claims.workspace_site_url;
      if (needsWorkspaceSetup) {
        await chrome.tabs.create({ url: chrome.runtime.getURL('workspace-setup/index.html') });
      } else if (!onboardingCompleted) {
        await chrome.tabs.create({ url: chrome.runtime.getURL('onboarding/index.html') });
      }
      // Close welcome tab
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tabs[0]?.id) await chrome.tabs.remove(tabs[0].id);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'stretch', maxWidth: 360, margin: '0 auto' }}>
      <input
        type="email"
        placeholder="Email"
        value={email}
        onChange={e => setEmail(e.target.value)}
        style={inputStyle}
      />
      <input
        type="text"
        placeholder="GL-XXXX-XXXX-XXXX-XXXX"
        value={key}
        onChange={e => setKey(e.target.value)}
        style={{ ...inputStyle, fontFamily: 'ui-monospace, monospace' }}
      />
      <button onClick={submit} disabled={!email || !key || submitting} style={buttonStyle}>
        {submitting ? 'Activating…' : 'Activate'}
      </button>
      <button onClick={onBack} style={linkButtonStyle}>
        ← Back
      </button>
      {error && <p style={{ color: '#ef4444', margin: '8px 0 0', fontSize: 14 }}>{error}</p>}
    </div>
  );
}

async function getOrCreateDeviceId(): Promise<string> {
  const { 'auth.deviceId': existing } = await chrome.storage.local.get('auth.deviceId');
  if (existing) return existing;
  const fresh = crypto.randomUUID();
  await chrome.storage.local.set({ 'auth.deviceId': fresh });
  return fresh;
}

function friendlyError(code: string): string {
  switch (code) {
    case 'invalid_key':
      return "That key doesn't exist. Double-check the email in your activation email.";
    case 'email_not_authorized':
      return "That email isn't authorized for this license key.";
    case 'key_revoked':
      return 'This license key has been revoked. Contact support.';
    case 'device_limit_exceeded':
      return 'You have reached the 3-device limit. Sign out of a device from another browser first.';
    default:
      return `Activation failed: ${code}`;
  }
}

const inputStyle: React.CSSProperties = {
  padding: 14,
  borderRadius: 8,
  border: '1px solid #404040',
  background: '#171717',
  color: '#fafafa',
  fontSize: 16,
};

const buttonStyle: React.CSSProperties = {
  padding: 14,
  borderRadius: 8,
  border: 'none',
  background: '#fafafa',
  color: '#0a0a0a',
  fontSize: 16,
  fontWeight: 600,
  cursor: 'pointer',
};

const linkButtonStyle: React.CSSProperties = {
  background: 'transparent',
  color: '#a3a3a3',
  border: 'none',
  fontSize: 14,
  cursor: 'pointer',
  padding: 8,
};
```

- [ ] **Step 3: Build + manual visual check**

Run: `pnpm dev` — load unpacked extension, open `chrome-extension://<id>/welcome/index.html`.
Expected: page renders with both CTAs, "I have a license key" toggles to the form.

- [ ] **Step 4: Commit**

```bash
git add pages/welcome/
git commit -m "feat(extension): implement welcome UI with See-plans + license-key CTAs"
```

### Task 18: Scaffold + implement `pages/activate/`

**Files:**
- Create: `pages/activate/` (copy welcome scaffold)
- Create: `pages/activate/src/ActivateApp.tsx`

- [ ] **Step 1: Scaffold**

```bash
cp -r pages/welcome pages/activate
```

Rename in `pages/activate/package.json`: `@extension/welcome` → `@extension/activate`.

- [ ] **Step 2: Replace app with auto-activate**

```tsx
// pages/activate/src/ActivateApp.tsx
import { useEffect, useState } from 'react';
import ActivationForm from '../../welcome/src/ActivationForm';  // shared component

// We reuse ActivationForm's submit logic by driving it via auto-fill + auto-submit.
// Alternative: extract activate() to a pure function in a shared package. For this
// scope, a small duplicated auto-activate hook is fine.

const ENDPOINT = 'https://hbieoplhrwygajqripla.supabase.co/functions/v1/activate';

export default function ActivateApp() {
  const [status, setStatus] = useState<'pending' | 'success' | 'error'>('pending');
  const [message, setMessage] = useState('Activating…');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const email = params.get('email')?.trim().toLowerCase();
    const key = params.get('key')?.trim().toUpperCase();
    if (!email || !key) {
      setStatus('error');
      setMessage('Missing email or key in URL.');
      return;
    }

    (async () => {
      const deviceId = await getOrCreateDeviceId();
      try {
        const res = await fetch(ENDPOINT, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email, key, deviceId }),
        });
        const json = await res.json();
        if (!res.ok) {
          setStatus('error');
          setMessage(json.error ?? 'Activation failed.');
          return;
        }
        await chrome.storage.local.set({
          'auth.email': email,
          'auth.key': key,
          'auth.deviceId': deviceId,
          'auth.jwt': json.token,
          'auth.entitlementCache': { claims: json.claims, expiresAt: Date.now() + json.expiresIn * 1000 },
        });
        setStatus('success');
        setMessage('Activated! Redirecting…');

        const { onboardingCompleted } = await chrome.storage.local.get('onboardingCompleted');
        const needsWorkspaceSetup = json.claims.is_workspace_owner && !json.claims.workspace_site_url;
        const target = needsWorkspaceSetup
          ? 'workspace-setup/index.html'
          : onboardingCompleted
            ? null
            : 'onboarding/index.html';
        if (target) {
          await chrome.tabs.create({ url: chrome.runtime.getURL(target) });
        }
        const currentTab = await chrome.tabs.getCurrent();
        if (currentTab?.id) await chrome.tabs.remove(currentTab.id);
      } catch (e) {
        setStatus('error');
        setMessage(`Network error: ${String(e)}`);
      }
    })();
  }, []);

  return (
    <main style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: '-apple-system, system-ui, sans-serif',
      background: '#0a0a0a',
      color: '#fafafa',
      padding: 48,
    }}>
      <div style={{ textAlign: 'center' }}>
        <h1>{status === 'error' ? 'Activation failed' : 'Activating Glitches…'}</h1>
        <p style={{ color: '#a3a3a3' }}>{message}</p>
      </div>
    </main>
  );
}

async function getOrCreateDeviceId(): Promise<string> {
  const { 'auth.deviceId': existing } = await chrome.storage.local.get('auth.deviceId');
  if (existing) return existing;
  const fresh = crypto.randomUUID();
  await chrome.storage.local.set({ 'auth.deviceId': fresh });
  return fresh;
}
```

- [ ] **Step 3: Build verification**

Run: `pnpm build`
Expected: `dist/activate/index.html` exists.

- [ ] **Step 4: Commit**

```bash
git add pages/activate/
git commit -m "feat(extension): add activate page (auto-activate from magic-link URL)"
```

### Task 19: Scaffold + implement `pages/workspace-setup/`

**Files:**
- Create: `pages/workspace-setup/` (copy welcome scaffold)
- Create: `pages/workspace-setup/src/WorkspaceSetupApp.tsx`

- [ ] **Step 1: Scaffold**

```bash
cp -r pages/welcome pages/workspace-setup
```

Rename in `pages/workspace-setup/package.json`: package name → `@extension/workspace-setup`.

- [ ] **Step 2: Implement the wizard**

```tsx
// pages/workspace-setup/src/WorkspaceSetupApp.tsx
import { useEffect, useState } from 'react';

const CONFIGURE_ENDPOINT = 'https://hbieoplhrwygajqripla.supabase.co/functions/v1/create-workspace';
const JIRA_OAUTH_ENDPOINT = 'https://hbieoplhrwygajqripla.supabase.co/functions/v1/jira-oauth-exchange';

type JiraSite = { id: string; name: string; url: string };

export default function WorkspaceSetupApp() {
  const [name, setName] = useState('');
  const [sites, setSites] = useState<JiraSite[] | null>(null);
  const [selectedSite, setSelectedSite] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Prefill name from the placeholder stripe-webhook created ("<email>'s workspace")
    (async () => {
      const { 'auth.entitlementCache': cache } = await chrome.storage.local.get('auth.entitlementCache');
      setName(`${cache?.claims?.email ?? ''}'s workspace`);
    })();
  }, []);

  async function connectJira() {
    // Triggers the existing Atlassian OAuth flow against jira-oauth-exchange.
    // On success, populates `sites`.
    // (Details of the OAuth launchWebAuthFlow kept the same as today — see
    // existing Jira integration code in pages/options or pages/side-panel.)
    setError(null);
    try {
      // Call into the existing shared Atlassian OAuth helper if one exists;
      // otherwise port the logic here. Placeholder fetch for plan clarity:
      const jwt = await getJwt();
      const res = await fetch(JIRA_OAUTH_ENDPOINT + '?list-sites=1', {
        headers: { authorization: `Bearer ${jwt}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'jira_failed');
      setSites(json.sites);
    } catch (e) {
      setError(String(e));
    }
  }

  async function submit() {
    if (!name || !selectedSite || !sites) return;
    setSubmitting(true);
    setError(null);
    const site = sites.find(s => s.id === selectedSite)!;
    try {
      const jwt = await getJwt();
      const res = await fetch(CONFIGURE_ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${jwt}` },
        body: JSON.stringify({
          name,
          cloudId: site.id,
          siteName: site.name,
          siteUrl: site.url,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? 'configure_failed');
        return;
      }
      // Invalidate cache so next refresh picks up the workspace_site_url
      await chrome.storage.local.remove('auth.entitlementCache');
      await chrome.tabs.create({ url: chrome.runtime.getURL('onboarding/index.html') });
      const currentTab = await chrome.tabs.getCurrent();
      if (currentTab?.id) await chrome.tabs.remove(currentTab.id);
    } finally {
      setSubmitting(false);
    }
  }

  // UI (same styling tokens as welcome/activate)
  return (
    <main style={pageStyle}>
      <div style={{ maxWidth: 560, width: '100%' }}>
        <h1 style={{ margin: '0 0 24px' }}>Finish setting up your workspace</h1>
        <p style={{ color: '#a3a3a3' }}>Give your team workspace a name and connect your Jira site.</p>

        <label style={labelStyle}>Workspace name</label>
        <input value={name} onChange={e => setName(e.target.value)} style={inputStyle} />

        <label style={{ ...labelStyle, marginTop: 24 }}>Jira site</label>
        {!sites ? (
          <button onClick={connectJira} style={buttonStyle}>Connect Atlassian</button>
        ) : (
          <select value={selectedSite ?? ''} onChange={e => setSelectedSite(e.target.value)} style={inputStyle}>
            <option value="" disabled>Choose a site…</option>
            {sites.map(s => <option key={s.id} value={s.id}>{s.name} ({s.url})</option>)}
          </select>
        )}

        <button
          onClick={submit}
          disabled={!name || !selectedSite || submitting}
          style={{ ...buttonStyle, marginTop: 32, width: '100%' }}>
          {submitting ? 'Saving…' : 'Save and continue'}
        </button>
        {error && <p style={{ color: '#ef4444' }}>{error}</p>}
      </div>
    </main>
  );
}

async function getJwt(): Promise<string> {
  const { 'auth.entitlementCache': cache } = await chrome.storage.local.get('auth.entitlementCache');
  if (!cache?.claims) throw new Error('not_authenticated');
  // Call activate to get a fresh JWT — extension always stores the raw JWT alongside claims in a future iteration
  // For now, re-POST activate to mint a fresh token.
  const { 'auth.email': email, 'auth.key': key, 'auth.deviceId': deviceId } = await chrome.storage.local.get([
    'auth.email', 'auth.key', 'auth.deviceId',
  ]);
  const res = await fetch('https://hbieoplhrwygajqripla.supabase.co/functions/v1/activate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, key, deviceId }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error('refresh_failed');
  await chrome.storage.local.set({
    'auth.entitlementCache': { claims: json.claims, expiresAt: Date.now() + json.expiresIn * 1000 },
    'auth.jwt': json.token,
  });
  return json.token;
}

const pageStyle: React.CSSProperties = {
  minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
  padding: 48, fontFamily: '-apple-system, system-ui, sans-serif', background: '#0a0a0a', color: '#fafafa',
};
const labelStyle: React.CSSProperties = { display: 'block', fontSize: 13, color: '#a3a3a3', margin: '0 0 8px' };
const inputStyle: React.CSSProperties = {
  width: '100%', padding: 14, borderRadius: 8, border: '1px solid #404040',
  background: '#171717', color: '#fafafa', fontSize: 16, boxSizing: 'border-box',
};
const buttonStyle: React.CSSProperties = {
  padding: 14, borderRadius: 8, border: 'none', background: '#fafafa',
  color: '#0a0a0a', fontSize: 16, fontWeight: 600, cursor: 'pointer',
};
```

Note: the `connectJira` + `getJwt` helpers are sketched at plan level; wiring them into the existing Atlassian-OAuth flow means reusing whatever exists in `pages/side-panel/src/jira/` (adapt, don't duplicate). If a shared helper doesn't yet exist, add one during this task inside `packages/shared/src/jira-oauth.ts` and call it from both places.

- [ ] **Step 3: Build verification**

Run: `pnpm build`
Expected: `dist/workspace-setup/index.html` exists.

- [ ] **Step 4: Commit**

```bash
git add pages/workspace-setup/ packages/shared
git commit -m "feat(extension): add workspace-setup wizard page"
```

---

## Phase 7 — Extension: manifest + background + side panel

### Task 20: Manifest changes

**Files:**
- Modify: `chrome-extension/manifest.ts`

- [ ] **Step 1: Drop `identity` permission**

In `manifest.ts`, change:
```ts
permissions: ['activeTab', 'storage', 'sidePanel', 'declarativeNetRequest', 'identity'],
```
to:
```ts
permissions: ['activeTab', 'storage', 'sidePanel', 'declarativeNetRequest'],
```

- [ ] **Step 2: Add `web_accessible_resources`**

Add to the manifest object (before `icons`):

```ts
web_accessible_resources: [
  {
    resources: ['activate/index.html', 'welcome/index.html', 'workspace-setup/index.html'],
    matches: ['https://glitches.studionope.nl/*'],
    use_dynamic_url: false,
  },
],
```

- [ ] **Step 3: Build + open dist/manifest.json**

Run: `pnpm build && cat dist/manifest.json | jq '.permissions,.web_accessible_resources'`
Expected: `identity` absent; `web_accessible_resources` present with the three pages.

- [ ] **Step 4: Commit**

```bash
git add chrome-extension/manifest.ts
git commit -m "feat(extension): drop identity permission, add web_accessible_resources for activation pages"
```

### Task 21: Background — action-click router + onInstalled

**Files:**
- Modify: `chrome-extension/src/background/index.ts`

- [ ] **Step 1: Replace panel-behavior with action router**

Find the line:
```ts
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);
```
Replace with:

```ts
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(console.error);

const openOrFocusTab = async (relPath: string) => {
  const url = chrome.runtime.getURL(relPath);
  const existing = await chrome.tabs.query({ url: `${url}*` });
  if (existing.length > 0 && existing[0].id !== undefined) {
    await chrome.tabs.update(existing[0].id, { active: true });
    if (existing[0].windowId !== undefined) {
      await chrome.windows.update(existing[0].windowId, { focused: true });
    }
    return;
  }
  await chrome.tabs.create({ url });
};

chrome.action.onClicked.addListener(async tab => {
  const { 'auth.email': email, 'auth.key': key, onboardingCompleted } = await chrome.storage.local.get([
    'auth.email', 'auth.key', 'onboardingCompleted',
  ]);

  if (!email || !key) {
    await openOrFocusTab('welcome/index.html');
    return;
  }

  const entitled = await isEntitled();
  if (!entitled) {
    await openOrFocusTab('welcome/index.html');
    return;
  }

  const { 'auth.entitlementCache': cache } = await chrome.storage.local.get('auth.entitlementCache');
  const claims = cache?.claims;
  const needsWorkspaceSetup = claims?.is_workspace_owner && !claims?.workspace_site_url;
  if (needsWorkspaceSetup) {
    await openOrFocusTab('workspace-setup/index.html');
    return;
  }

  if (!onboardingCompleted) {
    await openOrFocusTab('onboarding/index.html');
    return;
  }

  if (tab.id !== undefined) await chrome.sidePanel.open({ tabId: tab.id });
});
```

- [ ] **Step 2: Replace onInstalled no-op with welcome-tab open**

Find:
```ts
chrome.runtime.onInstalled.addListener(details => {
  if (details.reason === 'install') {
    // No auto-tab; the extension icon flag in the toolbar signals installation.
  }
});
```
Replace with:
```ts
chrome.runtime.onInstalled.addListener(details => {
  if (details.reason === 'install') {
    void chrome.tabs.create({ url: chrome.runtime.getURL('welcome/index.html') });
  }
});
```

- [ ] **Step 3: Extend syncSidePanelVisibilityForTab to disable on new pages**

Find `syncSidePanelVisibilityForTab`. Change the `enabled:` check:

```ts
const isNonPanelPage = (url?: string): boolean => {
  if (!url) return false;
  return [OPTIONS_PAGE_URL, chrome.runtime.getURL('welcome/index.html'), chrome.runtime.getURL('onboarding/index.html'),
          chrome.runtime.getURL('activate/index.html'), chrome.runtime.getURL('workspace-setup/index.html')]
    .some(u => url.startsWith(u));
};

const syncSidePanelVisibilityForTab = async (tabId: number, url?: string) => {
  try {
    const { onboardingCompleted } = await chrome.storage.local.get('onboardingCompleted');
    await chrome.sidePanel.setOptions({
      tabId,
      enabled: onboardingCompleted === true && !isNonPanelPage(url),
      path: 'side-panel/index.html',
    });
  } catch { /* ignore */ }
};
```

(Delete the old `isOptionsPageUrl` helper if it was only used here — replaced by `isNonPanelPage`.)

- [ ] **Step 4: Build + load + manual smoke**

Run: `pnpm build`, reload the unpacked extension in `chrome://extensions/`.
Expected: on a fresh profile (or after clearing `chrome.storage.local`), installing the extension opens a new `welcome/` tab. Clicking the action icon while signed out reopens/focuses the welcome tab. The side panel doesn't open until `onboardingCompleted` is set.

- [ ] **Step 5: Commit**

```bash
git add chrome-extension/src/background/index.ts
git commit -m "feat(extension): route action-click by state, auto-open welcome on install, gate side panel on onboardingCompleted"
```

### Task 22: Side-panel Gate simplification + view deletions

**Files:**
- Modify: `pages/side-panel/src/SidePanel.tsx`
- Modify: `pages/side-panel/src/auth/useEntitlement.ts`
- Delete: `pages/side-panel/src/auth/useGoogleSignIn.ts`
- Delete: `pages/side-panel/src/views/SignInView.tsx`
- Delete: `pages/side-panel/src/views/PaywallView.tsx`
- Delete: `pages/side-panel/src/views/RedeemKeyView.tsx`
- Delete: `chrome-extension/src/background/google-oauth.ts`

- [ ] **Step 1: Rewrite useEntitlement to use email+key**

Replace the body of `pages/side-panel/src/auth/useEntitlement.ts`:

```ts
// pages/side-panel/src/auth/useEntitlement.ts
import { useEffect, useState, useCallback } from 'react';
import type { EntitlementClaims } from '@extension/shared';

type State =
  | { status: 'loading' }
  | { status: 'loaded'; claims: EntitlementClaims }
  | { status: 'error'; code: string; message: string };

const ENDPOINT = 'https://hbieoplhrwygajqripla.supabase.co/functions/v1/activate';

export function useEntitlement() {
  const [state, setState] = useState<State>({ status: 'loading' });

  const refresh = useCallback(async () => {
    setState({ status: 'loading' });

    const { 'auth.email': email, 'auth.key': key, 'auth.deviceId': deviceId,
            'auth.entitlementCache': cache } = await chrome.storage.local.get([
      'auth.email', 'auth.key', 'auth.deviceId', 'auth.entitlementCache',
    ]);

    if (!email || !key || !deviceId) {
      setState({ status: 'error', code: 'not_activated', message: 'No credentials on device' });
      return;
    }

    // Use cache if still valid
    if (cache && cache.expiresAt > Date.now()) {
      setState({ status: 'loaded', claims: cache.claims });
      return;
    }

    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, key, deviceId }),
      });
      const json = await res.json();
      if (!res.ok) {
        setState({ status: 'error', code: json.error ?? 'unknown', message: json.detail ?? json.error });
        return;
      }
      await chrome.storage.local.set({
        'auth.jwt': json.token,
        'auth.entitlementCache': { claims: json.claims, expiresAt: Date.now() + json.expiresIn * 1000 },
      });
      setState({ status: 'loaded', claims: json.claims });
    } catch (e) {
      setState({ status: 'error', code: 'network', message: String(e) });
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  return { state, refresh };
}
```

- [ ] **Step 2: Simplify SidePanel.tsx Gate**

In `pages/side-panel/src/SidePanel.tsx`, replace the `Gate` component:

```tsx
const Gate = ({ children }: { children: ReactNode }) => {
  const { state } = useEntitlement();

  if (state.status === 'loading') {
    return <div style={{ padding: 24 }}><span>Loading…</span></div>;
  }

  if (state.status === 'error' || state.claims.status === 'none') {
    // User shouldn't be in the side panel without entitlement — bounce them to welcome.
    void chrome.tabs.create({ url: chrome.runtime.getURL('welcome/index.html') });
    void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
    return <div style={{ padding: 24 }}><span>Redirecting…</span></div>;
  }

  return <>{children}</>;
};
```

Remove the now-unused imports (`useGoogleSignIn`, `SignInView`, `PaywallView`, `RedeemKeyView`).

- [ ] **Step 3: Delete obsolete files**

```bash
rm pages/side-panel/src/auth/useGoogleSignIn.ts
rm pages/side-panel/src/views/SignInView.tsx
rm pages/side-panel/src/views/PaywallView.tsx
rm pages/side-panel/src/views/RedeemKeyView.tsx
rm chrome-extension/src/background/google-oauth.ts
```

- [ ] **Step 4: Remove Google-oauth import from background**

In `chrome-extension/src/background/index.ts`, delete:
- The `import { handleGoogleSignIn, handleGoogleSignOut } from './google-oauth.js';` line
- The `if (message.type === 'GOOGLE_SIGN_IN')` / `GOOGLE_SIGN_OUT` handler branches
- Any remaining `chrome.identity.*` usages

- [ ] **Step 5: Type-check + build**

Run: `pnpm type-check && pnpm build`
Expected: no errors. If referenced, update any files still importing the deleted modules.

- [ ] **Step 6: Commit**

```bash
git add .
git commit -m "refactor(extension): replace Google-OAuth sign-in with email+key activation in Gate + useEntitlement; delete obsolete views/hook"
```

---

## Phase 8 — Extension: workspace admin UI

### Task 23: Member list + add-members UI

**Files:**
- Modify: `pages/options/src/...` (the workspace settings section)
- Create: `pages/options/src/workspace/AddMembers.tsx`
- Create: `pages/options/src/workspace/MemberList.tsx`

- [ ] **Step 1: Audit existing workspace area**

Run: `grep -rn "workspace-invite\|workspace-add-members\|workspace_members" pages/options/src/ chrome-extension/src/`
List the files that reference the old invite flow; they need updating.

- [ ] **Step 2: Implement AddMembers**

```tsx
// pages/options/src/workspace/AddMembers.tsx
import { useState } from 'react';

const ENDPOINT = 'https://hbieoplhrwygajqripla.supabase.co/functions/v1/workspace-add-members';

interface Props {
  workspaceId: string;
  seatsUsed: number;
  seatLimit: number;
  onAdded: () => void;
}

type Role = 'employee' | 'client';

export default function AddMembers({ workspaceId, seatsUsed, seatLimit, onAdded }: Props) {
  const [emailsText, setEmailsText] = useState('');
  const [role, setRole] = useState<Role>('employee');
  const [jiraProjectKey, setJiraProjectKey] = useState('');
  const [jiraProjectName, setJiraProjectName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [results, setResults] = useState<Array<{ email: string; status: string; error?: string }> | null>(null);

  const emails = emailsText.split(/[\n,]/).map(s => s.trim()).filter(Boolean);
  const remaining = seatLimit - seatsUsed;
  const willAdd = Math.min(emails.length, remaining);

  async function submit() {
    if (emails.length === 0) return;
    setSubmitting(true);
    setResults(null);
    try {
      const jwt = await getJwt();
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${jwt}` },
        body: JSON.stringify({
          workspaceId,
          members: emails.map(email => ({
            email,
            role,
            assignedJiraProjectKey: role === 'client' ? jiraProjectKey : undefined,
            assignedJiraProjectName: role === 'client' ? jiraProjectName : undefined,
          })),
        }),
      });
      const json = await res.json();
      setResults(json.results);
      if (json.results?.some((r: { status: string }) => r.status === 'added')) {
        setEmailsText('');
        onAdded();
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section>
      <h3>Add members</h3>
      <textarea
        placeholder="email@address.com, one per line or comma-separated"
        value={emailsText}
        onChange={e => setEmailsText(e.target.value)}
        rows={4}
        style={textareaStyle}
      />
      <div style={{ display: 'flex', gap: 12, marginTop: 12 }}>
        <label>
          Role{' '}
          <select value={role} onChange={e => setRole(e.target.value as Role)}>
            <option value="employee">Employee</option>
            <option value="client">External (client)</option>
          </select>
        </label>
        {role === 'client' && (
          <>
            <input placeholder="Jira project key" value={jiraProjectKey} onChange={e => setJiraProjectKey(e.target.value)} />
            <input placeholder="Jira project name" value={jiraProjectName} onChange={e => setJiraProjectName(e.target.value)} />
          </>
        )}
      </div>
      <button
        onClick={submit}
        disabled={emails.length === 0 || (role === 'client' && !jiraProjectKey) || submitting}
        style={{ marginTop: 12 }}>
        {submitting ? 'Adding…' : `Add ${willAdd} member${willAdd === 1 ? '' : 's'}`}
      </button>
      {emails.length > remaining && (
        <p style={{ color: '#f59e0b' }}>
          Only {remaining} seat{remaining === 1 ? '' : 's'} remaining. {emails.length - remaining} email{emails.length - remaining === 1 ? '' : 's'} will be skipped.
        </p>
      )}
      {results && (
        <ul>
          {results.map(r => (
            <li key={r.email}>{r.email} — {r.status}{r.error ? ` (${r.error})` : ''}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

async function getJwt(): Promise<string> {
  // Re-use the same JWT-fetch pattern — the extension stores the JWT after each activate call.
  const { 'auth.jwt': jwt } = await chrome.storage.local.get('auth.jwt');
  if (!jwt) throw new Error('not_authenticated');
  return jwt;
}

const textareaStyle: React.CSSProperties = {
  width: '100%', padding: 10, borderRadius: 6, border: '1px solid #333',
  background: '#171717', color: '#fafafa', fontFamily: 'ui-monospace, monospace', fontSize: 13,
};
```

- [ ] **Step 3: Implement MemberList**

```tsx
// pages/options/src/workspace/MemberList.tsx
import { useEffect, useState } from 'react';

const LIST_ENDPOINT = 'https://hbieoplhrwygajqripla.supabase.co/functions/v1/list-workspace-members';
const REMOVE_ENDPOINT = 'https://hbieoplhrwygajqripla.supabase.co/functions/v1/remove-member';
const RESEND_ENDPOINT = 'https://hbieoplhrwygajqripla.supabase.co/functions/v1/workspace-add-members';

type Member = {
  email: string;
  role: 'admin' | 'employee' | 'client';
  activated_at: string | null;
  joined_at: string;
};

interface Props {
  workspaceId: string;
  refreshKey: number;
}

export default function MemberList({ workspaceId, refreshKey }: Props) {
  const [members, setMembers] = useState<Member[] | null>(null);

  useEffect(() => {
    (async () => {
      const jwt = await getJwt();
      const res = await fetch(LIST_ENDPOINT, {
        headers: { authorization: `Bearer ${jwt}` },
      });
      const json = await res.json();
      setMembers(json.members ?? null);
    })();
  }, [workspaceId, refreshKey]);

  async function remove(email: string) {
    const jwt = await getJwt();
    await fetch(REMOVE_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${jwt}` },
      body: JSON.stringify({ workspaceId, email }),
    });
    setMembers(members?.filter(m => m.email !== email) ?? null);
  }

  async function resend(member: Member) {
    const jwt = await getJwt();
    await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${jwt}` },
      body: JSON.stringify({
        workspaceId,
        members: [{ email: member.email, role: member.role === 'admin' ? 'employee' : member.role }],
      }),
    });
  }

  if (!members) return <p>Loading members…</p>;

  return (
    <section>
      <h3>Members</h3>
      <ul>
        {members.map(m => {
          const isPending = m.activated_at === null;
          return (
            <li key={m.email}>
              <strong>{m.email}</strong> ({m.role}) —{' '}
              {isPending ? `Pending — email sent ${relativeTime(m.joined_at)}` : `Activated ${relativeTime(m.activated_at!)}`}
              {m.role !== 'admin' && (
                <>
                  {' '}
                  {isPending && <button onClick={() => resend(m)}>Resend email</button>}{' '}
                  <button onClick={() => remove(m.email)}>{isPending ? 'Revoke & free seat' : 'Remove'}</button>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

async function getJwt(): Promise<string> {
  const { 'auth.jwt': jwt } = await chrome.storage.local.get('auth.jwt');
  if (!jwt) throw new Error('not_authenticated');
  return jwt;
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const hours = diff / 3_600_000;
  if (hours < 1) return 'just now';
  if (hours < 24) return `${Math.floor(hours)}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}
```

- [ ] **Step 4: Wire into existing options workspace section**

Find the existing workspace admin area in `pages/options/src/...`. Replace whatever renders the old invite-token flow with the new `<AddMembers>` + `<MemberList>` components. Pass `workspaceId` from the cached entitlement claims.

- [ ] **Step 5: Build + manual smoke**

Run: `pnpm build`, reload the extension. Manually: sign in as a team admin, open options → workspace → confirm the new UI renders.

- [ ] **Step 6: Commit**

```bash
git add pages/options/
git commit -m "feat(extension): add members + member list UI in workspace settings"
```

---

## Phase 9 — Marketing site

### Task 24: Implement `/pricing` page

**Files:**
- Modify: `marketing-site/pricing.html`

- [ ] **Step 1: Replace stub with real implementation per the `marketing-site/README.md` spec**

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Pricing — Glitches</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    body { margin: 0; font-family: -apple-system, system-ui, sans-serif; background: #0a0a0a; color: #fafafa; padding: 48px 24px; }
    .wrap { max-width: 920px; margin: 0 auto; }
    h1 { font-size: 40px; margin: 0 0 16px; }
    .sub { color: #a3a3a3; font-size: 16px; margin: 0 0 48px; max-width: 640px; }
    .plans { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
    .plan { background: #141414; border: 1px solid #262626; border-radius: 16px; padding: 32px; }
    .plan.highlight { border-color: #fafafa; position: relative; }
    .badge { position: absolute; top: -12px; left: 24px; background: #fafafa; color: #0a0a0a; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; }
    .plan h2 { margin: 0 0 8px; font-size: 22px; }
    .price { font-size: 40px; font-weight: 700; margin: 16px 0 4px; }
    .price span { font-size: 16px; color: #a3a3a3; font-weight: 400; }
    .billing { color: #a3a3a3; margin: 0 0 24px; font-size: 14px; }
    ul { list-style: none; padding: 0; margin: 0 0 24px; }
    li { padding: 6px 0; color: #d4d4d4; font-size: 14px; }
    li::before { content: '✓ '; color: #22c55e; }
    button { width: 100%; background: #fafafa; color: #0a0a0a; border: none; padding: 14px; font-size: 15px; font-weight: 600; border-radius: 10px; cursor: pointer; }
    button:disabled { opacity: 0.5; cursor: default; }
    .desktop-note { color: #a3a3a3; font-size: 13px; margin-top: 24px; text-align: center; }
    @media (max-width: 720px) { .plans { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <div class="wrap">
    <h1>Glitches</h1>
    <p class="sub">Ship better bug reports. Capture annotated screenshots, record screen videos, and open GitHub issues without leaving the tab. Both plans start with a <strong>7-day free trial</strong>.</p>

    <div class="plans">
      <div class="plan">
        <h2>Monthly</h2>
        <div class="price">$12.99<span>/mo</span></div>
        <p class="billing">Billed monthly. Cancel any time.</p>
        <ul>
          <li>Unlimited issue reports to GitHub</li>
          <li>Annotated screenshots + recordings with mic narration</li>
          <li>Use on up to 3 devices per account</li>
        </ul>
        <button data-plan="monthly">Start 7-day free trial</button>
      </div>

      <div class="plan highlight">
        <div class="badge">Save 23%</div>
        <h2>Annual</h2>
        <div class="price">$9.99<span>/mo</span></div>
        <p class="billing">$119.88 billed annually.</p>
        <ul>
          <li>Everything in Monthly</li>
          <li>2 months free</li>
        </ul>
        <button data-plan="annual">Start 7-day free trial</button>
      </div>
    </div>

    <p class="desktop-note">Glitches requires desktop Chrome (or Edge/Brave/Arc). Mobile browsers aren't supported.</p>
  </div>

  <script>
    const BACKEND = 'https://hbieoplhrwygajqripla.supabase.co/functions/v1';
    document.querySelectorAll('button[data-plan]').forEach(btn => {
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        btn.textContent = 'Opening Stripe…';
        try {
          const res = await fetch(`${BACKEND}/create-checkout`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ plan: btn.dataset.plan }),
          });
          const { url, error } = await res.json();
          if (error) { alert(error); return; }
          location.href = url;
        } finally {
          btn.disabled = false;
          btn.textContent = 'Start 7-day free trial';
        }
      });
    });
  </script>
</body>
</html>
```

- [ ] **Step 2: Update `create-checkout` to drop the mandatory email field**

Modify `backend/supabase/functions/create-checkout/index.ts`:
- Remove the `customer_email` requirement from the body validation.
- In the Stripe session creation call, remove `customer_email: ...` and add `customer_creation: 'always'` (so Stripe creates a customer from the email the user types in Checkout).

- [ ] **Step 3: Deploy + manual smoke**

Run:
```bash
supabase functions deploy create-checkout --project-ref hbieoplhrwygajqripla
```
Open `glitches.studionope.nl/pricing` in a browser, click Monthly → confirm Stripe Checkout opens with a blank email field.

- [ ] **Step 4: Commit**

```bash
git add marketing-site/pricing.html backend/supabase/functions/create-checkout/index.ts
git commit -m "feat(marketing): real pricing page; create-checkout drops mandatory email"
```

### Task 25: Implement `/activate` landing page

**Files:**
- Create: `marketing-site/activate.html`

- [ ] **Step 1: Write the page**

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Activate Glitches</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    body { margin: 0; font-family: -apple-system, system-ui, sans-serif; background: #0a0a0a; color: #fafafa; min-height: 100vh; display: grid; place-items: center; padding: 24px; }
    .card { max-width: 480px; text-align: center; }
    h1 { margin: 0 0 16px; font-size: 28px; }
    p { color: #a3a3a3; line-height: 1.55; margin: 0 0 24px; }
    a.btn { display: inline-block; padding: 14px 28px; border-radius: 12px; background: #fafafa; color: #0a0a0a; text-decoration: none; font-weight: 600; font-size: 15px; }
    a.btn.secondary { background: transparent; color: #fafafa; border: 1px solid #404040; margin-top: 12px; }
    pre { user-select: all; font-family: ui-monospace, monospace; font-size: 13px; background: #141414; padding: 12px; border-radius: 8px; text-align: left; color: #fafafa; margin-top: 32px; }
    .muted { color: #737373; font-size: 12px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Activate Glitches</h1>
    <p>Click below to open the Glitches extension and activate your account.</p>
    <a id="open-ext" class="btn" href="#">Open Glitches</a><br>
    <a class="btn secondary" href="https://chromewebstore.google.com/detail/elmkfbjmlbphimnmggmlmbggpjfajnha" target="_blank" rel="noopener noreferrer">Install from the Chrome Web Store →</a>
    <p class="muted" style="margin-top: 32px;">If the button above doesn't work, open the Glitches extension, click <strong>I have a license key</strong>, and paste:</p>
    <pre id="creds">loading…</pre>
  </div>
  <script>
    const EXT_ID = 'elmkfbjmlbphimnmggmlmbggpjfajnha';
    const params = new URLSearchParams(location.search);
    const email = params.get('email') || '';
    const key = params.get('key') || '';
    document.getElementById('creds').textContent = `Email: ${email}\nKey:   ${key}`;
    document.getElementById('open-ext').href =
      `chrome-extension://${EXT_ID}/activate/index.html?email=${encodeURIComponent(email)}&key=${encodeURIComponent(key)}`;
  </script>
</body>
</html>
```

- [ ] **Step 2: Commit**

```bash
git add marketing-site/activate.html
git commit -m "feat(marketing): add /activate landing page for magic-link deep-link"
```

### Task 26: Update `/success` copy

**Files:**
- Modify: `marketing-site/success.html`

- [ ] **Step 1: Replace body copy**

Change the primary message from "open the extension and sign in with the same Google account" to:

```html
<h1>You're in. 🎉</h1>
<p>Your 7-day free trial is active. Check your email for an activation link — subject line <strong>"Activate Glitches"</strong>.</p>
<p>The email usually arrives within 30 seconds. If you don't see it, check your spam folder or <a href="/resend?session_id=<session>">resend the activation email</a>.</p>
<p><a href="https://chromewebstore.google.com/detail/elmkfbjmlbphimnmggmlmbggpjfajnha">Install the extension from the Chrome Web Store →</a></p>
```

(The `/resend` link is sugar — optional to build in this PR; if skipped, remove that line.)

- [ ] **Step 2: Commit**

```bash
git add marketing-site/success.html
git commit -m "feat(marketing): update /success copy to point users at the activation email"
```

---

## Phase 10 — Delete old code

### Task 27: Remove deprecated Edge Functions + old pricing page

**Files:**
- Delete: `backend/supabase/functions/redeem-key/`
- Delete: `backend/supabase/functions/workspace-invite/`
- Delete: `backend/supabase/functions/accept-invite/`
- Delete: `backend/supabase/functions/revoke-invite/`
- Delete: `backend/supabase/functions/list-workspace-invites/`
- Delete: `pages/pricing/`

- [ ] **Step 1: Audit references**

Run: `grep -rn "redeem-key\|workspace-invite\|accept-invite\|revoke-invite\|list-workspace-invites\|pages/pricing" --exclude-dir=node_modules --exclude-dir=dist .`
Expected: matches only in the design/plan docs + the function folders themselves. If the extension still references any of these endpoints or the `pages/pricing` workspace, fix before deleting.

- [ ] **Step 2: Delete directories**

```bash
rm -rf backend/supabase/functions/redeem-key
rm -rf backend/supabase/functions/workspace-invite
rm -rf backend/supabase/functions/accept-invite
rm -rf backend/supabase/functions/revoke-invite
rm -rf backend/supabase/functions/list-workspace-invites
rm -rf pages/pricing
```

- [ ] **Step 3: Build to verify no straggling imports**

Run: `pnpm type-check && pnpm build`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "chore: delete deprecated pricing page + invite/redeem Edge Functions"
```

(The Edge Functions themselves stay *deployed* until the cleanup commit in a separate PR per rollout plan — `supabase functions delete` is run manually in the cleanup PR.)

---

## Phase 11 — E2E testing + polish

### Task 28: E2E welcome-tab smoke test

**Files:**
- Create: `tests/e2e/specs/page-welcome.test.ts`

- [ ] **Step 1: Write the test**

```ts
// tests/e2e/specs/page-welcome.test.ts
// Smoke test: on a fresh extension install, the welcome tab auto-opens
// and both CTAs render.

import { browser, expect, $ } from '@wdio/globals';

describe('Welcome tab', () => {
  it('renders See-plans + manual-activation CTAs on fresh install', async () => {
    // WDIO launches a clean Chrome profile with the packed extension loaded.
    // The extension's onInstalled handler should have opened welcome/index.html.
    await browser.waitUntil(
      async () => {
        const tabs = await browser.getWindowHandles();
        for (const t of tabs) {
          await browser.switchToWindow(t);
          const url = await browser.getUrl();
          if (url.includes('welcome/index.html')) return true;
        }
        return false;
      },
      { timeout: 5000, timeoutMsg: 'welcome tab did not open' },
    );

    const seePlans = await $('a=See plans →');
    await expect(seePlans).toBeExisting();
    const keyButton = await $('button=I have a license key');
    await expect(keyButton).toBeExisting();

    await keyButton.click();
    const emailInput = await $('input[type=email]');
    await expect(emailInput).toBeExisting();
    const keyInput = await $('input[placeholder*="GL-"]');
    await expect(keyInput).toBeExisting();
  });
});
```

- [ ] **Step 2: Run e2e**

Run: `pnpm e2e`
Expected: new test PASSes. Older e2e tests that assumed Google sign-in view may fail — update or delete them in the same commit.

- [ ] **Step 3: Commit**

```bash
git add tests/e2e/specs/
git commit -m "test(e2e): add welcome-tab smoke test; update tests broken by sign-in removal"
```

### Task 29: End-to-end manual test pass

- [ ] **Step 1: Clear state**

Wipe the test account (same process as earlier in this conversation: delete `accounts` row → cascades; cancel Stripe sub + customer). Start from truly empty.

- [ ] **Step 2: Run the full testing checklist from the spec §9**

Check off each row:

- [ ] Solo paid user end-to-end
- [ ] Workspace admin bootstrap (pay Team → email → activate → setup wizard → Jira connect → `configure-workspace` → land on onboarding)
- [ ] Workspace member add + activate (admin adds 3 emails → 3 emails sent → each activates)
- [ ] Lifetime grant (`admin-grant-lifetime` → activate)
- [ ] Manual-paste fallback (welcome → "I have a license key" → paste)
- [ ] Invalid key → `invalid_key`
- [ ] Wrong email for solo → `email_not_authorized`
- [ ] Device cap → `device_limit_exceeded`
- [ ] Revoked solo key → `key_revoked`
- [ ] Admin revokes pending member → seat freed, subsequent magic-link click fails
- [ ] Admin removes activated member → locks out within 24h
- [ ] `subscription.deleted` → key revoked
- [ ] Jira OAuth flow still works
- [ ] GitHub user-attachments video upload still works

- [ ] **Step 3: File any bugs as a short list**

If the checklist surfaces problems, either fix them inline and commit a follow-up fixup, or file them as TODO comments in `docs/superpowers/specs/2026-04-23-auth-switch-design.md` open risks section to address in the cleanup PR.

### Task 30: Open the PR

- [ ] **Step 1: Create PR**

Run:
```bash
gh pr create --title "feat: auth switch (Google OAuth → magic link + license key)" --body "$(cat <<'EOF'
## Summary
- Replaces Google OAuth with email + license key activation delivered via Resend magic links
- Four account origins (solo sub, Team/Enterprise admin bootstrap, workspace member add, lifetime grant) converge on a single `activate` Edge Function
- Workspaces use a shared license key bound to up to `seat_limit` member emails
- Drops `chrome.identity` permission — fewer scary-sounding permissions on the CWS install screen

## Spec + plan
- Design: `docs/superpowers/specs/2026-04-23-auth-switch-design.md`
- Plan: `docs/superpowers/plans/2026-04-23-auth-switch.md`

## Test plan
- [x] Database migration applied, schema verified
- [x] `activate` integration tests passing (solo + workspace + error paths)
- [x] E2E smoke of welcome tab
- [x] Full manual checklist from spec §9 completed

## Follow-up (separate cleanup PR, ~1 week post-merge)
- Delete `entitlement`, `redeem-key`, `workspace-invite`, `accept-invite`, `revoke-invite`, `list-workspace-invites` Edge Functions (kept deployed during grace window)
- Remove `GOOGLE_OAUTH_CLIENT_ID` + `GOOGLE_OAUTH_CLIENT_SECRET` Supabase secrets

🤖 Generated with [Claude Code](https://claude.com/claude-code)
EOF
)"
```
Expected: PR URL. Share with reviewer.

---

## Self-review notes

- **Spec coverage:** Every spec section maps to at least one task:
  - §1 Flows → Tasks 7–13 (Edge Functions), 16–19 (extension pages)
  - §2 Data model → Task 1 (migration), Tasks 2, 5 (key format + auth helpers)
  - §3 Edge Functions → Tasks 6–15
  - §4 Extension changes → Tasks 16–22, 27
  - §5 Marketing site → Tasks 24–26
  - §6 Email delivery → Task 3, 4 (helpers + templates)
  - §7 Super admin → Task 12
  - §8 Rollout → Task 30 (PR)
  - §9 Testing → Tasks 28, 29
- **No placeholders**: all steps show concrete code or exact commands. The two areas with intentional "adapt to existing helper" notes (Task 19 Jira OAuth wiring, Task 23 JWT storage) explicitly flag the assumption and specify the fallback: build the helper if it doesn't exist.
- **Type consistency**: `EntitlementClaims` shape is the single source of truth (from `jwt.ts`), referenced by `resolveClaims` in Task 8, by `useEntitlement` in Task 22, by background routing in Task 21, and by the workspace-setup wizard in Task 19. The `auth.jwt` storage key is introduced in Task 19 and consumed by Task 23 — consistent.
