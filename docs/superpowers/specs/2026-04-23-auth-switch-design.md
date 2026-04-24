# Auth System Switch — Magic Link + License Key

**Date:** 2026-04-23
**Status:** Proposed
**Scope:** Chrome (Chrome Web Store). Firefox explicitly out of scope.

## Summary

Replace Google OAuth with email + license key activation delivered via Resend magic links. Four account origins (solo subscription, Team/Enterprise admin bootstrap, workspace member invite, lifetime grant) converge on one `activate` Edge Function. Workspaces use a single shared license key bound to an allow-list of up to `seat_limit` member emails. The existing `license_keys` table is extended to cover all key types.

## Context

Prior state uses `chrome.identity.launchWebAuthFlow` → Google OAuth → entitlement JWT. Problems this switch solves:

- **Email mismatch pitfall:** today a user can pay on Stripe under email A, then try to sign into the extension with Google account B, and see "no subscription". The new model has one email per account, entered once at checkout, used everywhere.
- **Install-time friction:** `identity` permission + Google-branded OAuth consent screen on first sign-in adds a scary-looking hop for a paid SaaS that doesn't need Google for anything.
- **Third-party dependency:** Google OAuth client IDs, managed redirect URIs, scope grants — all maintenance overhead we can drop.

## Goals

- Remove Google OAuth entirely from the extension and backend.
- One unified identity model across solo subscribers, workspace members, and lifetime users.
- Stripe checkout → activation email → working extension, end-to-end, with no Google account involvement.
- Workspace admins self-serve member management from the extension's existing workspace settings area.
- Chrome Web Store install screen shows fewer permissions.

## Non-goals

- Firefox parity. (Chrome-only for this work.)
- Password-based auth.
- Alternative social login (GitHub/Apple/etc.).
- Self-service lifetime-deal checkout — `admin-grant-lifetime` covers manual grants for now.
- Shrinking the 24h entitlement JWT TTL or building hard revoke-now. Current ≤24h lag is acceptable.

---

## 1. Account origins and activation flows

All three origin flows share one pricing-and-checkout front door and one activation-email format. The differences are what `stripe-webhook` (or `admin-grant-lifetime`) writes to the database before sending the email.

### Flow A — Paying solo subscription

1. User lands on `glitches.studionope.nl/pricing`, picks a solo plan, clicks the CTA.
2. Marketing page POSTs to `create-checkout` with `{ plan }`. Marketing page no longer collects email — Stripe Checkout does.
3. User enters email in Stripe Checkout, pays. Stripe redirects to `/success` showing "Check your email for the activation link."
4. Stripe fires `customer.subscription.created` webhook. `stripe-webhook` detects a **solo** price id and:
   - Generates a license key (random, displayable — see §2 Key format).
   - Inserts `license_keys(type='solo', owner_email=<email>, key=<new_key>)`.
   - Upserts `accounts(email, license_key=<new_key>)`.
   - Inserts/updates the `subscriptions` row (unchanged from today).
   - Invokes `send-activation-email` with `context: 'solo'`.
5. User receives email, clicks the magic link → activates → lands on onboarding.

### Flow B — Team/Enterprise admin initial activation

Team/Enterprise plans bundle a workspace. The workspace, workspace key, and admin membership are all created at webhook time so the admin can activate immediately without a bootstrap problem.

1. User lands on pricing, picks Team (or Enterprise), clicks the CTA. Same Stripe Checkout flow as Flow A.
2. Stripe fires `customer.subscription.created`. `stripe-webhook` detects a **team/enterprise** price id and:
   - Generates a license key.
   - Creates `workspaces` row with `name='<email>'s workspace'` (placeholder), `owner_email=<email>`, `plan_tier='team'` or `'enterprise'`, `plan_status=<sub.status>`, `seat_limit=<10 for team | 25 for enterprise>`, `stripe_customer_id=<sub.customer>`.
   - Inserts `license_keys(type='workspace', workspace_id=<w>, owner_email=<email>, seat_limit=<n>, key=<new_key>)`.
   - Upserts `accounts(email)` — `accounts.license_key` stays null for workspace members (including admin; they resolve entitlement via `workspace_members`, not `accounts.license_key`).
   - Inserts `workspace_members(workspace_id=<w>, email=<email>, role='admin')`.
   - Inserts `subscriptions` row.
   - Invokes `send-activation-email` with `context: 'workspace_admin_bootstrap'`.
3. Admin receives email, clicks the magic link → activates. The minted entitlement JWT shows `workspace_id` but `workspace_site_url = null` (Jira integration not yet configured).
4. Extension detects an unconfigured workspace for an admin (see §4 Extension changes — "first-run workspace setup wizard") → routes the admin to the setup wizard instead of onboarding.
5. Wizard collects workspace name + Jira site selection → calls `configure-workspace` (renamed from `create-workspace`, now an update endpoint) → updates `workspaces.name` + inserts `workspace_integrations` row.
6. Wizard then lands the admin on onboarding (or directly on the "Add members" area if they want to skip onboarding).

### Flow C — Workspace member (admin adds emails)

1. Admin has already completed Flow B (activated + workspace configured). Opens workspace settings, pastes emails into "Add members", picks role per row (`employee` or `client`) and — for clients — the Jira project.
2. Side panel calls `workspace-add-members`:
   - Verifies caller is a workspace admin via their entitlement JWT.
   - For each email: checks seat cap (excluding duplicates), inserts `workspace_members(workspace_id, email, role, assigned_jira_project_key?, assigned_jira_project_name?)`.
   - For each newly-added email: invokes `send-activation-email` with `context: 'workspace_member'` + the workspace's existing key + the member's email + workspace name.
3. Each member receives the email independently and activates via the common flow below. Extension detects workspace is already configured → goes straight to onboarding.

### Flow D — Lifetime grant (super admin)

1. Super admin (email allowlisted in `SUPER_ADMIN_EMAILS`) calls `admin-grant-lifetime` with the target email.
2. Function generates a key, inserts `license_keys(type='lifetime', owner_email=<email>)`, upserts `accounts(email, license_key=<new_key>)`, invokes `send-activation-email` with `context: 'lifetime'`.
3. Future self-serve lifetime-deal: a Stripe product with `mode=payment` feeds the same path via `checkout.session.completed`, no new infra.

### Common — Extension-side activation

The activation email contains:

- **Primary CTA** — "Activate Glitches" button linking to `https://glitches.studionope.nl/activate?email=<X>&key=<Y>`.
- **Manual fallback** — plaintext: "Or activate manually in the extension. Email: `<X>`, Key: `<Y>`".

When the user clicks the magic link:

1. Lands on `https://glitches.studionope.nl/activate` — a small static page hosted on the marketing site. It shows "Welcome! Click to open Glitches" plus the CWS install link as fallback.
2. Clicking "Open Glitches" deep-links to `chrome-extension://<cws-id>/activate/index.html?email=<X>&key=<Y>`. Works because `activate/index.html` is listed in the extension manifest's `web_accessible_resources` with the marketing-site origin in `matches`, and `use_dynamic_url` is `false`. Production extension ID is stable (CWS-assigned `elmkfbjmlbphimnmggmlmbggpjfajnha`).
3. `activate/index.html` generates a new `deviceId` (UUID, stored locally), POSTs `{ email, key, deviceId }` to the `activate` Edge Function.
4. Backend validates, registers the device, mints an entitlement JWT (24h TTL, identical claim shape to today's).
5. Extension stores `{ email, key, deviceId }` and the JWT in `chrome.storage.local`. Routing after activation:
   - If claims indicate workspace admin of an unconfigured workspace (`workspace_id` set, `workspace_site_url` null, `is_workspace_owner = true`) → open workspace setup wizard.
   - Else if `onboardingCompleted` flag is false → open onboarding.
   - Else → open side panel (though this shouldn't happen right after activation; if it does, user is re-activating on a new device and should skip onboarding).
6. On subsequent JWT refreshes, the extension re-POSTs `{ email, key, deviceId }` to `activate`. Same endpoint handles first-activation and refresh.

If the magic link doesn't work (email client stripped the URL, user is on a different device), the user opens the extension's welcome tab, clicks "I have a license key", pastes email + key → same `activate` call, same result.

---

## 2. Data model changes

### Extend `license_keys`

The existing table is extended to hold every kind of key (solo, workspace, lifetime). Existing single-redemption columns (`redeemed_at`, `redeemed_email`) remain for legacy lifetime-deal rows; new rows ignore them.

```sql
alter table public.license_keys
  add column seat_limit    int,                                              -- null for solo/lifetime; N for workspace
  add column workspace_id  uuid references public.workspaces(id) on delete cascade,
  add column owner_email   text references public.accounts(email),
  add column revoked_at    timestamptz;

-- type column widens informally to 'solo' | 'workspace' | 'lifetime' (enforced at app layer).

create index license_keys_by_workspace  on public.license_keys(workspace_id) where workspace_id is not null;
create index license_keys_by_owner      on public.license_keys(owner_email)  where owner_email is not null;
```

### Extend `accounts`

```sql
alter table public.accounts
  add column license_key text references public.license_keys(key);
-- null for workspace members (they resolve to the workspace's shared key via workspace_members).
-- set for solo and lifetime accounts (1:1).
```

### Extend `workspace_members`

```sql
alter table public.workspace_members
  add column activated_at timestamptz;
-- set by `activate` on first successful activation for (workspace_id, email).
-- null = pending. Drives the admin UI "Pending for N days" timer.
```

### New table `activation_events`

```sql
create table public.activation_events (
  id          uuid primary key default gen_random_uuid(),
  email       text not null,
  key         text,                             -- nullable: failed lookups may not match a key
  device_id   uuid,
  success     boolean not null,
  error_code  text,                             -- 'invalid_key' | 'email_not_authorized' | 'device_cap' | 'key_revoked' | ...
  ip_hash     text,                             -- SHA-256 of client IP, for rate-limit bucketing
  user_agent  text,
  created_at  timestamptz not null default now()
);

create index activation_events_by_email_time on public.activation_events(email, created_at desc);
create index activation_events_by_ip_time    on public.activation_events(ip_hash, created_at desc);
```

Used for abuse-control rate-limits and ops visibility.

### Revocation semantics

- `license_keys.revoked_at` — set on sub cancel (solo and workspace), lifetime revoke (rare), or manual ops action. `activate` returns `401 key_revoked` when set.
- Workspace *member* revocation is a `workspace_members` row delete; the workspace key itself is not revoked.
- Existing 24h JWT keeps working until expiry, then lock-out on next refresh. Matches today's sub-cancel behaviour.

### Key format

Displayable, opaque, ~24 chars of base32-ish alphabet. Example: `GL-XKP3-9W7R-N4ZB-M2CY`.

- Prefix `GL-` for "Glitches" — aids copy-paste confusion diagnosis.
- Groups of 4 separated by `-` for human readability / copy-paste accuracy.
- Alphabet excludes visually ambiguous chars (0/O, 1/l/I).
- Generated via `crypto.getRandomValues` → base32 encode → group + prefix. Uniqueness enforced by PK on `license_keys.key`.
- Displayed in emails, admin UI, and the manual-paste form. Stored verbatim in DB and `chrome.storage.local`. Normalised to uppercase + trimmed by `activate` on input.

---

## 3. Edge Function changes

### New — `activate`

Handles both first-time activation and ongoing JWT refresh (consolidates what was `entitlement` + a new activation endpoint into one).

```ts
// POST /functions/v1/activate
//   body:    { email: string, key: string, deviceId: string }
//   success: { token: string, claims: EntitlementClaims, expiresIn: number }  // shape unchanged
//   errors:  401 invalid_key | 401 key_revoked | 403 email_not_authorized
//            | 403 device_limit_exceeded (returns device list like today)
//            | 429 rate_limited
```

Logic (in order):

1. Rate-limit by `ip_hash` via `activation_events` (e.g. 10 attempts per IP per 10min).
2. Look up `license_keys` by key. If missing → `invalid_key`. If `revoked_at` set → `key_revoked`.
3. Authorise email against key type:
   - `solo` / `lifetime`: `owner_email === email`.
   - `workspace`: email must appear in `workspace_members` with `workspace_id = key.workspace_id`.
   Else → `email_not_authorized`.
4. Device registration (same 3-device-per-email cap as today):
   - If `devices.id = deviceId` exists → update `last_seen_at`.
   - Else if device count for this email < 3 → insert row.
   - Else → `device_limit_exceeded`.
5. If `type = 'workspace'` and `activated_at` is null on the member row → set it now.
6. Mint entitlement JWT using the existing claims-resolution code (sub status, workspace context, Jira site, etc.) — this logic migrates from `entitlement` verbatim.
7. Log success/error to `activation_events`.

### New — `send-activation-email`

Internal helper invoked by `stripe-webhook`, `workspace-add-members`, and `admin-grant-lifetime`. Not publicly callable.

```ts
// internal: sendActivationEmail({ email, key, context })
//   context: 'solo' | 'workspace' | 'lifetime'
//   workspace context adds workspace name to subject + body
```

Implementation: one `fetch` to Resend's `/emails` endpoint using `RESEND_API_KEY` (scoped, stored in Supabase secrets). Sender is `Glitches <glitches@studionope.nl>`.

Email payload:

- **Subject (solo/lifetime):** "Activate Glitches"
- **Subject (workspace):** "[<workspace_name>] invited you to Glitches"
- **Body:** brand header, "Welcome / You've been invited. Click to activate." Primary button links to `https://glitches.studionope.nl/activate?email=<X>&key=<Y>`. Plaintext block shows the same email + key for manual fallback. Footer has support contact.

### New — `admin-grant-lifetime`

Super-admin-only. Caller identity checked via their entitlement JWT; caller email must appear in the `SUPER_ADMIN_EMAILS` environment variable (comma-separated). Initial allowlist: `bas@studionope.nl,tijs@studionope.nl`.

```ts
// POST /functions/v1/admin-grant-lifetime
//   body: { email: string, note?: string }
//   action:
//     - generate key, insert license_keys(type='lifetime', owner_email=email, note?)
//     - upsert accounts(email, license_key=<new_key>)
//     - invoke send-activation-email
```

### Rewritten — `stripe-webhook`

Branches on plan tier. Must be idempotent — Stripe retries; don't re-generate keys if a matching row already exists.

**On `customer.subscription.created` (solo plan):**

1. Look up `license_keys` where `owner_email = <email>` and `type = 'solo'`. If exists and not revoked → skip key creation (idempotent).
2. Else: generate key, insert `license_keys(type='solo', owner_email=<email>, key=<new_key>)`.
3. Upsert `accounts(email, license_key=<new_key>)`.
4. Upsert `subscriptions` row (existing code).
5. Invoke `send-activation-email(context='solo')`.

**On `customer.subscription.created` (team/enterprise plan):**

1. Look up `workspaces` where `stripe_customer_id = <sub.customer>`. If exists → skip workspace creation (idempotent).
2. Else: insert `workspaces(name='<email>'s workspace', owner_email=<email>, plan_tier='team' or 'enterprise', plan_status=<sub.status>, seat_limit=<10 or 25>, stripe_customer_id=<sub.customer>)`.
3. Look up `license_keys` where `workspace_id = <w>`. If exists and not revoked → skip.
4. Else: generate key, insert `license_keys(type='workspace', workspace_id=<w>, owner_email=<email>, seat_limit=<n>, key=<new_key>)`.
5. Upsert `accounts(email)` (no `license_key` — workspace members resolve via `workspace_members`).
6. Ensure `workspace_members(workspace_id=<w>, email=<email>, role='admin')` exists (upsert).
7. Upsert `subscriptions` row.
8. Invoke `send-activation-email(context='workspace_admin_bootstrap')`.

**On `customer.subscription.updated` (any tier):**

- Update `subscriptions` row (existing).
- Propagate `plan_status` to the matching `workspaces` row for workspace-tier plans (existing, at `index.ts:77-100`).
- No new key generation.

**On `customer.subscription.deleted` (any tier):**

- Existing: sets workspace `plan_status` to canceled for workspace plans.
- New: set `license_keys.revoked_at = now()` on the matching key (lookup via `stripe_customer_id` → `workspaces.id` → `license_keys.workspace_id` for workspace plans; via `owner_email` for solo plans).
- Existing entitlement-resolution logic already treats canceled workspace as "fall back to own sub", which would then find a revoked key and return `none`. Workspace members lock out on next JWT refresh (≤24h).

**On `checkout.session.completed` with `mode = 'payment'` (future lifetime product):**

- Generate key, insert `license_keys(type='lifetime', owner_email=<email>)`.
- Upsert `accounts(email, license_key=<new_key>)`.
- Invoke `send-activation-email(context='lifetime')`.
- No `subscriptions` row.

### Rewritten — `workspace-add-members`

Replaces the existing `workspace-invite` / `accept-invite` pair. One-shot add, no separate accept step.

```ts
// POST /functions/v1/workspace-add-members   (admin only)
//   body: {
//     workspaceId: string,
//     members: Array<{
//       email: string,
//       role: 'employee' | 'client',
//       assignedJiraProjectKey?: string,
//       assignedJiraProjectName?: string
//     }>
//   }
//   returns: Array<{ email, status: 'added' | 'already_member' | 'seat_limit' | 'error', error? }>
```

1. Verify caller is workspace admin (via JWT).
2. For each member, inside a transaction per-member:
   - Check seat cap (`workspace_members` count < `workspaces.seat_limit`).
   - Skip if already a member.
   - Insert row.
   - Invoke `send-activation-email` with `context: 'workspace'`.

### Deleted functions

| Function | Reason |
|---|---|
| `entitlement` | Merged into `activate` |
| `redeem-key` | Public redemption goes away; lifetime grants now via `admin-grant-lifetime` |
| `workspace-invite` | Replaced by `workspace-add-members` (no separate invite token step) |
| `accept-invite` | Same — one-shot add |
| `revoke-invite` | No invites to revoke; members are added/removed directly |
| `list-workspace-invites` | Same |

### Rewritten (semantic shift) — `create-workspace` → renamed `configure-workspace`

In the new model, the workspace row itself is created by `stripe-webhook` at payment time (because the admin needs the workspace key to activate). The former "create-workspace" function becomes "configure-workspace": it updates the placeholder workspace's name and inserts the `workspace_integrations` row.

```ts
// POST /functions/v1/configure-workspace   (admin of the workspace only)
//   body: { name, cloudId, siteName, siteUrl }
//   action:
//     - verify caller is workspace admin (via JWT)
//     - verify workspace_integrations row does NOT yet exist (first-run only)
//     - update workspaces.name
//     - insert workspace_integrations
//     - return updated workspace
```

Authentication shifts from `verifyGoogleAccessToken` to reading the caller's entitlement JWT (same approach used by the other already-JWT-authenticated functions).

### Unchanged functions (aside from swapping Google-token auth for JWT auth where applicable)

`create-checkout`, `list-devices`, `remove-device`, `delete-workspace`, `transfer-ownership`, `workspace-config`, `update-member`, `remove-member`, `list-workspace-members`, `jira-oauth-exchange`, `connect-workspace-jira`, `disconnect-workspace-jira`. All authenticate via the entitlement JWT, which keeps the same shape. Any function that currently accepts a `googleAccessToken` body parameter is updated to read the caller's entitlement JWT from the `Authorization: Bearer` header instead.

---

## 4. Extension changes

### New pages

- `pages/welcome/` — full-tab welcome page. Two visually-distinct CTAs:
  - **Primary** "See plans →" — opens `https://glitches.studionope.nl/pricing` in a new tab.
  - **Also visible** "I have a license key" — reveals inline email + key form. Submit POSTs to `activate`. On success, stores credentials, closes the welcome tab, opens `/onboarding`.
  - Both CTAs clearly distinct (no small link), consistent with design brief. For users who signed in on a prior install, re-installing and pasting their email+key is the same flow as a fresh activation.
- `pages/activate/` — landing for the magic-link deep link. Listed in `web_accessible_resources` with the marketing-site origin in `matches`. Parses `?email=X&key=Y`, POSTs to `activate`, shows success/error, routes to `/workspace-setup`, `/onboarding`, or the side panel depending on claims (see post-activation routing in §1).

### New — first-run workspace setup wizard

For Team/Enterprise admins on first activation. Lives at `pages/workspace-setup/` (full tab) or as a distinct view inside the existing options page — whichever fits the current settings-area structure better; final placement decided in implementation. Collects:

- Workspace name (prefilled with the placeholder from `stripe-webhook`, editable).
- Jira site selection: triggers the existing per-member Atlassian OAuth flow, lets admin pick a cloudId + site.
- Calls `configure-workspace` on submit.
- On success → close setup tab → open onboarding tab (or add-members flow if admin wants to jump there).

The extension detects this state from entitlement JWT claims: `is_workspace_owner = true` AND `workspace_site_url = null`. Routing logic in `background/index.ts` covers this before routing to onboarding or the side panel.

### Updated background (`chrome-extension/src/background/index.ts`)

1. Remove `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })`.
2. Add action-click handler that routes by entitlement state:
   - Unsigned / unsubscribed → open or focus the welcome tab.
   - Signed-in + workspace admin + workspace unconfigured → open or focus the workspace setup wizard.
   - Signed-in + entitled + onboarding incomplete → open or focus the onboarding tab.
   - Fully onboarded → open the side panel.
3. Re-enable auto-open on install:
   ```ts
   chrome.runtime.onInstalled.addListener(details => {
     if (details.reason === 'install') {
       chrome.tabs.create({ url: chrome.runtime.getURL('welcome/index.html') });
     }
   });
   ```
4. `syncSidePanelVisibilityForTab` — extend disable rules: side panel is disabled globally until `onboardingCompleted` flag is true, and on options/welcome/onboarding/activate tabs as before.

### Updated auth layer (`pages/side-panel/src/auth/`)

- **Delete** `useGoogleSignIn.ts`.
- `useEntitlement.ts` — reads `{ email, key, deviceId }` from `chrome.storage.local`, POSTs to `activate`. All downstream consumers (cached JWT, refresh cadence, claims shape) unchanged.
- **New** `useActivation.ts` — used by welcome and activate pages. Takes `{ email, key }`, POSTs to `activate`, stores credentials on success.

### Updated side panel (`pages/side-panel/src/SidePanel.tsx`)

The `Gate` component simplifies substantially. Because the side panel can only be open when the user is fully onboarded, `Gate` no longer needs to render sign-in, paywall, or redeem-key views — if it's rendering at all, entitlement is either valid or being refreshed. Unexpected "no entitlement" states route the user back to the welcome tab and close the side panel.

- **Delete** `SignInView.tsx`, `PaywallView.tsx`, `RedeemKeyView.tsx`.

### Updated options — workspace admin UI

Existing workspace settings area gains an **Add members** block (admin-only):

```
Add members to <WorkspaceName>

  email, email, email            (textarea — one-per-line or comma-separated)
  Role:  [ employee ▾ ]          (bulk default; per-row override when role = client to pick Jira project)
  [ Add 3 members ]              (label reflects parsed count, disabled when exceeds remaining seats)

Current members (6 / 10 seats used)
  admin@acme.com      admin       Activated 3d ago           —
  joe@acme.com        employee    Activated 1h ago           [Remove]
  mary@acme.com       employee    Pending — email sent 5d ago [Revoke & free seat] [Resend email]
```

- `activated_at` drives the "Activated" / "Pending" label and timing.
- `Remove` and `Revoke & free seat` are the same DB action (delete `workspace_members` row). Label differs by state for clarity. Admin cannot remove themselves from their own workspace.
- `Resend email` re-invokes `send-activation-email` for that member.

### Manifest changes (`chrome-extension/manifest.ts`)

```jsonc
// Remove:
-  "permissions": ["identity", "activeTab", "storage", "sidePanel", "cookies", "declarativeNetRequest", "scripting"],
+  "permissions": ["activeTab", "storage", "sidePanel", "cookies", "declarativeNetRequest", "scripting"],

-  "oauth2": { "client_id": "...", "scopes": ["email", "openid", "profile"] },

// Add:
+  "web_accessible_resources": [
+    {
+      "resources": ["activate/index.html", "welcome/index.html"],
+      "matches": ["https://glitches.studionope.nl/*"],
+      "use_dynamic_url": false
+    }
+  ]
```

Dropping `identity` is a CWS install-screen UX win. It's a permission *removal* — no extended review.

### Storage schema

```ts
// chrome.storage.local after this change
{
  'auth.email':              string,                  // user's email (account identifier)
  'auth.key':                string,                  // license key (bearer credential for re-auth)
  'auth.deviceId':           string,                  // UUID generated on first activation
  'auth.entitlementCache':   { claims, expiresAt },   // unchanged

  'onboardingCompleted':     boolean,
  // other unrelated existing keys unchanged
}
```

Same risk profile as today's `auth.googleAccessToken` entry.

### Files deleted

| Path | Reason |
|---|---|
| `chrome-extension/src/background/google-oauth.ts` | Google OAuth helper |
| `pages/side-panel/src/auth/useGoogleSignIn.ts` | Google sign-in hook |
| `pages/side-panel/src/views/SignInView.tsx` | Pre-sign-in view (welcome tab covers this) |
| `pages/side-panel/src/views/PaywallView.tsx` | In-panel paywall (pricing lives on marketing site) |
| `pages/side-panel/src/views/RedeemKeyView.tsx` | Inline redeem flow (welcome tab "I have a license key" covers this) |
| `pages/pricing/` entire workspace | Bundled pricing page superseded by marketing-site page |

### `chrome.identity` code paths to verify

Jira OAuth (`jira-oauth-exchange`) and GitHub PAT / user-attachments cookies are **independent** of the app's auth switch. They don't use `chrome.identity.getAuthToken` — Jira uses `chrome.identity.launchWebAuthFlow` which works without the `identity` permission (it only needs `https://<extension-id>.chromiumapp.org/` as redirect, which is allowed even after dropping `identity`). GitHub cookies are read via `chrome.cookies` (unchanged permission). Both continue to work unchanged.

---

## 5. Marketing site changes

The real pricing page and supporting surfaces get built in `marketing-site/` as part of this PR.

### `/pricing` — real implementation

Replaces the current stub. Matches the spec in `marketing-site/README.md`:

- Two plan cards (Monthly / Annual with "Save 23%" badge).
- No email input on this page — Stripe Checkout collects it.
- POST to `create-checkout` with `{ plan }` only (backend uses Stripe Checkout's built-in email collection).
- Standard trust signals, FAQ, desktop-only note.

### `/activate` — new static page

Landing for magic-link deep-links. Renders:

```
Welcome! Click below to open Glitches and activate your account.

[ Open Glitches ]    → chrome-extension://<cws-id>/activate/index.html?email=<X>&key=<Y>

Don't have the extension installed yet?
[ Install from the Chrome Web Store ]

Manual activation
If the button above doesn't work, open the Glitches extension, click "I have a license key",
and paste:
  Email: <X>
  Key:   <Y>
```

All data (email, key) comes from the URL query params. No backend call from this page.

### `/success` — updated copy

Now says "Check your email for the activation link" rather than the current "open the extension and sign in with the same Google account". The existing Resend email arrives within seconds of Stripe's webhook firing.

### `/cancelled` — unchanged

---

## 6. Email delivery

### Provider

Resend. Verified domains, API key, and Supabase secret are already provisioned:

- `send.studionope.nl` (pre-existing, verified).
- `studionope.nl` (verified 2026-04-23 as part of this spec prep). DNS records added in Cloudflare zone `studionope.nl`: DKIM at `resend._domainkey`, SPF TXT + MX at `send`.
- Resend API key (`RESEND_API_KEY`): scoped to `sending_access`, domain-restricted to `send.studionope.nl` (will also cover `studionope.nl` once propagated), stored in Supabase secrets for the `glitches` project.

### Sender

`Glitches <glitches@studionope.nl>`. Reply-to same address.

### Templates

Two templates, both HTML + plaintext:

1. **Solo / lifetime activation**
   - Subject: `Activate Glitches`
   - Hero line, "Welcome!", primary button, plaintext fallback block, footer.
2. **Workspace member activation**
   - Subject: `<workspace_name> invited you to Glitches`
   - Body explains who invited them, primary button, plaintext fallback block.

Stored as inline template strings in `backend/supabase/functions/_shared/email-templates.ts`. If template volume grows later, revisit (MJML, Resend Audiences, etc.) — not needed now.

---

## 7. Super admin allowlist

- Env var `SUPER_ADMIN_EMAILS` in Supabase secrets, comma-separated.
- Initial value: `bas@studionope.nl,tijs@studionope.nl`.
- Read by `admin-grant-lifetime` and any future super-admin endpoints.
- Admin list is updated by setting the secret via `supabase secrets set` — no deploy needed.

---

## 8. Rollout

### One PR

Everything lands in a single PR:

1. DB migration file `backend/supabase/migrations/0010_auth_switch.sql` — extends `license_keys`, `accounts`, `workspace_members`; creates `activation_events`.
2. New + rewritten Edge Functions deployed together.
3. Extension update submitted to CWS in the same change.
4. Marketing site `/pricing` + `/activate` + `/success` copy.

Old Edge Functions (`entitlement`, `redeem-key`, `workspace-invite`, `accept-invite`, `revoke-invite`, `list-workspace-invites`) stay deployed but unused when the new extension version rolls out — the new extension doesn't call them. `create-workspace` stays but its handler code is replaced in place (renamed semantically to `configure-workspace`; URL path is kept to avoid breaking any deep links that reference `/functions/v1/create-workspace` — decided in implementation whether to keep the URL or migrate both ends).

### Cleanup commit (≈1 week after PR lands)

Small follow-up commit once the new extension is stable in CWS and we're confident no old-version clients are still calling the deprecated endpoints:

- `supabase functions delete entitlement redeem-key workspace-invite accept-invite revoke-invite list-workspace-invites`
- `supabase secrets unset GOOGLE_OAUTH_CLIENT_ID GOOGLE_OAUTH_CLIENT_SECRET`

### Prod data today

Confirmed empty as of the start of this spec: `accounts`, `devices`, `subscriptions` all wiped for the one test account. If any non-empty rows exist at deploy time (e.g. legacy lifetime-deal rows in `license_keys` from the old `redeem-key` flow), we either leave them dormant (users already have the Google sign-in flow, can't re-activate) or run a small one-off script to mint keys and email them. Pre-deploy step: re-verify row counts in prod; if non-zero, add the script.

### Chrome Web Store submission

CWS treats this as a permission-*removing* change (`identity` gone, `oauth2` block gone). That puts it on the fast track — no extended review, automatic listing update. `web_accessible_resources` addition is standard and non-sensitive. Expect approval in <24h per recent timing.

---

## 9. Testing checklist

### Happy paths

- [ ] **Solo paid user end-to-end:** new Stripe test customer → Checkout → email arrives within 30s of webhook → click link → `/activate` page → deep-link to extension → activate → onboarding.
- [ ] **Workspace admin bootstrap:** pay Team plan → activation email for admin (subject "Activate Glitches", context `workspace_admin_bootstrap`) → click link → activate → extension routes to workspace setup wizard (NOT onboarding) → wizard prefilled with placeholder name → admin edits name + connects Jira site → `configure-workspace` succeeds → `workspace_site_url` now present in claims → admin lands on add-members flow or onboarding.
- [ ] **Workspace member add + activate:** from above state, admin adds 3 members → 3 emails go out (subject "`<workspace_name>` invited you to Glitches") → each member activates independently → each sees only their allowed Jira project (for `role=client`). Members do NOT see the workspace setup wizard (already configured).
- [ ] **Lifetime grant:** `admin-grant-lifetime` invoked by `bas@studionope.nl` → activation email → activate.
- [ ] **Manual-paste fallback:** on welcome tab, click "I have a license key", paste → activate without clicking a magic link.

### Error paths

- [ ] Invalid key → `401 invalid_key`.
- [ ] Correct key, wrong email for a solo account → `403 email_not_authorized`.
- [ ] Correct key, correct email, already at device cap → `403 device_limit_exceeded` with device list returned.
- [ ] Revoked solo key (sub cancelled) → `401 key_revoked`.
- [ ] Rate-limit: 11 invalid attempts from same IP in 10min → `429 rate_limited`.

### Revocation + pending

- [ ] Admin revokes pending workspace member → seat count drops immediately → magic link the member hasn't clicked still points at the URL, but clicking it results in `403 email_not_authorized`.
- [ ] Admin removes activated workspace member → their current JWT works up to 24h, then next refresh fails → side panel locks out → icon click opens welcome tab.

### Stripe lifecycle

- [ ] Subscription deleted → `license_keys.revoked_at` set → subsequent activations fail.
- [ ] Trial ends, card fails → subscription status `past_due` → existing JWT keeps working (per existing `resolveStatus` logic), no activation interruption.

### Regression

- [ ] Jira OAuth flow (per-member) still works post-switch.
- [ ] GitHub user-attachments video upload still works.
- [ ] Onboarding tour unchanged.

---

## 10. Open risks and mitigations

| Risk | Mitigation |
|---|---|
| Magic-link email goes to spam on some providers | Plaintext key in the same email serves as manual fallback; no one is locked out. Monitor Resend bounce rate post-launch. |
| User enters a Stripe Checkout email with a typo | They receive no activation email; "Resend activation email" link on `/success` lets them trigger re-send after correcting via Stripe's customer portal. If email is genuinely wrong, support escalation path via Stripe customer lookup. |
| Old extension version (pre-update) still tries to call `entitlement` after cleanup commit | 1-week grace window before deletion. If a user hasn't updated in a week, their extension silently fails and they're prompted to update via CWS update channel. |
| License key leaked (pasted in Slack, committed to a repo) | Device cap (3) limits blast radius. User can self-serve remove devices from the existing account settings area. For full compromise, support sets `revoked_at` and issues a new key via `admin-grant-lifetime` or a `rotate-key` endpoint (future). |

---

## 11. Appendix — environment + secrets

After this change, Supabase secrets for the `glitches` project:

- **Keep:** `ENTITLEMENT_JWT_SECRET`, `JIRA_OAUTH_CLIENT_ID`, `JIRA_OAUTH_CLIENT_SECRET`, `STRIPE_*_PRICE_*`, `STRIPE_SECRET_KEY` (webhook also), `STRIPE_WEBHOOK_SECRET`, `MARKETING_SITE_URL`.
- **Add:** `RESEND_API_KEY` (done), `SUPER_ADMIN_EMAILS` (new).
- **Remove (in cleanup commit):** `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`.
