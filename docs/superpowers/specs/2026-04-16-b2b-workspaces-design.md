# B2B Workspaces — Design Spec

**Date:** 2026-04-16
**Status:** Approved (brainstorming complete, ready for implementation plan)
**Foundation branch:** `feat/paywall` — B2B work builds on top, not merged in yet
**Scope:** Agency-tier multi-tenant workspace system; Jira-only for launch; B2C flow untouched.

---

## 1. Why

Studio N.O.P.E. sells the Chrome extension to **agencies and software teams** who want their clients or internal staff to file visual bug reports without managing Jira credentials themselves. Today the extension is single-user B2C: each person connects their own GitHub/Jira/Productive.

B2B adds a tenancy layer:

- **One Agency customer** = one Workspace (company tenant).
- **An admin** configures the workspace, connects the company's Jira site once, invites people via a single allowlisted link.
- **Invitees land** in the extension **pre-configured** — clients locked to one Jira project, employees covered by the subscription but otherwise unrestricted.
- **Attribution preserved** — every invitee still does their own Atlassian OAuth so Jira comments/issues show the real person, not a shared service account.

---

## 2. Non-goals for v1

- Productive or GitHub B2B support (Jira only)
- SSO, SCIM, custom branding, audit logs, Slack/email notifications
- Per-project fine-grained permissions beyond "one project assigned to a client"
- Web-based admin dashboard (it's in-extension)
- Per-client seat billing or weighted seats (flat tier, equal-weight seats)
- Migration tooling for existing B2C users to "join" a workspace

---

## 3. Foundation we reuse from `feat/paywall`

Already built, consumed as-is:

- **Supabase project `glitches`** — Postgres + Edge Functions + Auth
- **`chrome.identity` Google sign-in** — admin, employee, client all use it
- **`accounts`, `devices`, `subscriptions`, `license_keys` tables** + migrations
- **`/entitlement` Edge Function** — returns a JWT with subscription status (extended in §7)
- **Stripe Checkout + webhook** — new Agency product added as another Stripe price
- **`redeem-key` atomic claim pattern** — mirrored for `accept-invite`
- **`PaywallView`, `SignInView`, `RedeemKeyView`** — reused; new views added for B2B
- **Device cap + JWT cache** — applies identically to B2B users

---

## 4. Roles

| Role | Consumes seat? | Side panel UI | Can pick Jira/GitHub freely? | Admin dashboard access? |
|------|----------------|----------------|-------------------------------|--------------------------|
| `admin` | No | Full B2C + "Workspace" card | Yes | Yes |
| `employee` | Yes | Full B2C | Yes (but Jira cloudId pre-filled) | No |
| `client` | Yes | B2C layout, Connectors filtered to workspace's Jira, repo selector hidden in create-issue form, locked to one project | No — Jira workspace-pinned | No |

Before a workspace exists, an "admin-to-be" is simply a signed-in user whose subscription has `plan=agency` and no `workspace_members` row. The admin role only exists *within* a workspace. Every member must belong to exactly one workspace in v1 — enforced by `workspace_members_one_workspace_per_email` unique index.

**Ownership:** one workspace has exactly one `owner_admin`. Other admins are co-admins with identical permissions except:
- Only owner can transfer ownership
- Only owner can delete the workspace
- Owner must transfer before leaving
- Billing is tied to owner's Stripe customer (out-of-scope to transfer billing automatically in v1)

---

## 5. Data model

New tables in a migration file `0005_workspaces.sql` on the `feat/paywall` foundation.

```sql
-- Tenancy
create table workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_email text not null references accounts(email),
  plan_tier text not null check (plan_tier in ('agency')),
  plan_status text not null check (plan_status in ('trialing','active','past_due','canceled')),
  seat_limit int not null default 10,
  past_due_since timestamptz,       -- set when plan_status flips to past_due
  created_at timestamptz not null default now(),
  deleted_at timestamptz             -- soft delete; hard purge after 30d
);

-- Members
create table workspace_members (
  workspace_id uuid not null references workspaces(id) on delete cascade,
  email text not null references accounts(email),
  role text not null check (role in ('admin','employee','client')),
  assigned_jira_project_key text,    -- required iff role='client'
  assigned_jira_project_name text,
  joined_at timestamptz not null default now(),
  primary key (workspace_id, email),
  check (role <> 'client' or assigned_jira_project_key is not null)
);
create unique index workspace_members_one_workspace_per_email on workspace_members(email);

-- Workspace-level Jira site (one per workspace)
create table workspace_integrations (
  workspace_id uuid primary key references workspaces(id) on delete cascade,
  cloud_id text not null,
  site_name text not null,
  site_url text not null,
  connected_by_email text not null,
  connected_at timestamptz not null default now()
);

-- Invites
create table workspace_invites (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  token text not null unique,                   -- high-entropy random, goes in the URL
  role text not null check (role in ('employee','client')),
  assigned_jira_project_key text,               -- required iff role='client'
  assigned_jira_project_name text,
  allowed_emails text[] not null,                -- store lowercased for case-insensitive match
  consumed_by_email text[] not null default '{}', -- also lowercased

  created_by_email text not null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
```

**Seat usage** = `count(*) from workspace_members where workspace_id=$1 and role <> 'admin'`.
Check against `workspaces.seat_limit` at invite-accept time, not invite-generate time.

---

## 6. Edge Functions (new)

All under `backend/supabase/functions/`. Auth is either a Google access token (same as existing functions) or an invite token where noted.

| Function | Auth | Purpose |
|---|---|---|
| `create-workspace` | Google | First-run setup. Body: `{ name, cloudId, siteName, siteUrl }`. Creates `workspaces` row + `workspace_integrations` row + `workspace_members(role=admin, owner)` row. Requires caller's subscription has `plan=agency`. |
| `workspace-config` | Google | Returns the caller's workspace context: `{ workspace, role, integration, assignedProject }`. Used by extension on entitlement refresh + on demand. |
| `workspace-invite` | Google (admin role required) | Create an invite. Body: `{ role, allowedEmails, projectKey?, projectName? }`. Returns `{ token, url }`. |
| `accept-invite` | Google | Body: `{ token }`. Validates: not revoked, caller's email in `allowed_emails` (case-insensitive), not already consumed by this email, workspace not over seat limit, workspace not frozen (i.e. plan_status ∈ {trialing, active, or past_due within 7-day grace per §9}). On success: atomic insert into `workspace_members` + append email to `consumed_by_email`. |
| `revoke-invite` | Google (admin) | Body: `{ inviteId }`. Sets `revoked_at`. |
| `update-member` | Google (admin) | Change another member's role or assigned project. Body: `{ email, role?, projectKey?, projectName? }`. Owner role transitions require `transfer-ownership`. Demoting a `client` to `employee`/`admin` clears `assigned_jira_project_*`; promoting to `client` requires project fields. Cannot target the owner. |
| `remove-member` | Google (admin) | Body: `{ email }`. Deletes `workspace_members` row. Cannot remove owner (422). |
| `connect-workspace-jira` | Google (admin) | Body: `{ cloudId, siteName, siteUrl }`. Upserts `workspace_integrations`. Verifies the caller's Jira OAuth access includes this cloudId (extension sends cloudId from its own OAuth result — backend trusts because admin is authenticated). |
| `disconnect-workspace-jira` | Google (admin) | Deletes `workspace_integrations` row. |
| `transfer-ownership` | Google (owner) | Body: `{ newOwnerEmail }`. Must be an existing admin in the workspace. |
| `delete-workspace` | Google (owner) | Body: `{ confirmName }`. Sets `workspaces.deleted_at`. Members immediately lose B2B mode on next entitlement refresh. |
| `list-workspace-members` | Google (admin) | Returns array for the dashboard members table. |
| `list-workspace-invites` | Google (admin) | Returns array for the dashboard invites table. |

Helpers in `_shared/workspaces.ts`: `getCallerMembership(email)`, `requireAdmin(email, workspaceId)`, `requireOwner(email, workspaceId)`.

---

## 7. Entitlement JWT extension

Existing `/entitlement` function already returns `{ token, claims, expiresIn }`. Extend the claims with workspace context so the extension can enter B2B mode purely from the token:

```ts
interface EntitlementClaims {
  // Existing:
  email: string;
  deviceId: string;
  status: 'active' | 'trialing' | 'past_due' | 'canceled' | 'none';
  plan: 'monthly' | 'annual' | 'key' | 'agency' | null;
  exp: number;

  // New (all null for B2C users):
  workspace_id: string | null;
  workspace_role: 'admin' | 'employee' | 'client' | null;
  workspace_plan_status: 'trialing' | 'active' | 'past_due' | 'canceled' | null;
  workspace_cloud_id: string | null;        // set for employees + clients + admins
  workspace_site_name: string | null;
  workspace_site_url: string | null;
  assigned_jira_project_key: string | null; // set only when role='client'
  assigned_jira_project_name: string | null;
  is_workspace_owner: boolean;
}
```

The extension reads these claims from cached storage on every UI render — no additional network round-trip for routing decisions (what to show, what to hide, what to lock).

JWT TTL stays 24h; workspace changes (role change, removal, plan state change) propagate on the next refresh. For urgent cases (admin removes a bad actor), the `/entitlement` endpoint can be called manually by the extension on a push from the background — not built for v1.

---

## 8. Extension changes

### 8.1 New page: `pages/admin/`

Standalone route alongside `pages/options/`, `pages/onboarding/`. Single-page scrollable dashboard, one card per section:

1. **Workspace** — name (inline edit), seats used, plan status, "Open Stripe Portal" button
2. **Jira connection** — "Connected to *site.atlassian.net* as *admin@site.com*" / "Switch Jira site" / "Disconnect Jira" with confirmation dialog
3. **Members** — table (email, role, assigned project if client, joined date), per-row actions "Change role" / "Remove". Owner row has "Transfer ownership" in place of remove.
4. **Invites** — create form at top (role toggle, project select for clients only, email textarea, generate button), pending-invites table below with "Copy link" and "Revoke" per row. Redeemed-count badge.
5. **Danger zone** (AccordionRow collapsed by default) — "Leave workspace" (co-admins only) / "Delete workspace" (owner only, requires typing workspace name)

Opened via:
- New **Workspace card** in `pages/options/` (visible only when `workspace_role='admin'`) with an "Open admin dashboard" button that opens `chrome-extension://<id>/admin/index.html` in a new tab
- Direct URL (if admin bookmarks it)
- Never linked from the client or employee side panel

Design system reuse: `SettingsCard`, `FormField`, `FormSection`, `AccordionRow`, `StatusDot`, `Icon`, all existing CSS tokens. **No new visual primitives.**

### 8.2 Side panel changes

Gate everything on `claims.workspace_role`:

- **role=client**:
  - Connectors section filters to just Jira. Jira connector displays the workspace's `site_name` (read-only, no edit button).
  - Create-issue form: repo selector hidden, destination is always the assigned Jira project
  - Actions card (Select, Canvas, Inspect, Record, Microphone) — **unchanged**
  - Page Issues — queries Jira (workspace cloudId + assigned project key) for tickets matching current URL, same filtering logic as the B2C GitHub flow
- **role=employee**:
  - Same layout as B2C; no restrictions
  - When opening the Jira connector for the first time, skip the "enter domain" step — workspace's `cloud_id` + `site_url` are pre-filled from claims; employee just clicks "Sign in with Atlassian" and tokens land in their own storage
- **role=admin**:
  - Same as employee, plus the Workspace card appears in options

### 8.3 Options page changes

Add a new **WorkspaceCard** component (role=admin only). Contents:
- Workspace name + plan badge
- "Open admin dashboard" primary button
- Seats usage summary ("4 of 10 seats")

### 8.4 First-run setup for admin

Opens in a new tab after sign-in when `plan=agency` + no workspace exists. Two-step wizard:

1. **Name your workspace** — single text input
2. **Connect your Jira** — "Sign in with Atlassian" button (reuses the OAuth module already on `feature/jira-integration`). On success, `create-workspace` edge function is called with the cloudId from the OAuth response.

Redirects to admin dashboard on completion.

### 8.5 First-run activation for invitees

When a user clicks an invite link:

```
https://visual-issue-reporter.studionope.nl/invite?token=<high-entropy>
```

The marketing page at `/invite`:
- Reads the token from the URL
- Checks for extension via `chrome.runtime.sendMessage` using `externally_connectable`
- If not installed → shows "Install Extension" CTA pointing to Chrome Web Store, stashes token in `localStorage` for pickup after install
- If installed → sends `{ type: 'ACCEPT_INVITE', token }` to the extension
- Extension opens side panel:
  - If user is not Google-signed-in yet → show `SignInView`, stash the token in `chrome.storage.local` as `pendingInviteToken`
  - On sign-in (or if already signed in) → background calls `/accept-invite` with the token; on success wipe `pendingInviteToken`, refresh entitlement JWT, drop user into role-appropriate UI
  - On failure (email not in allowlist / token revoked / seat full) → show reason in a `RedeemKeyView`-style screen with contact-admin guidance

`externally_connectable` addition to manifest:

```json
"externally_connectable": {
  "matches": ["https://visual-issue-reporter.studionope.nl/*"]
}
```

Marketing-site changes: one new static `/invite` page with the handoff JS.

### 8.6 Manifest additions (some already on `feature/jira-integration`)

Already applied:
- `key` field pinned → stable ID `edkooloobgaelgndnlgmonhgpgpcfepa`
- `identity` permission
- `auth.atlassian.com` + `api.atlassian.com` in `host_permissions`

Still needed for B2B:
- `externally_connectable` block above

---

## 9. Lifecycle & edge cases

Defined in brainstorming, repeated here as the authoritative reference.

**Invite:**
- Revocable at any time by any admin (sets `revoked_at`)
- No auto-expiry in v1
- Seat-limit check at accept time, not at generate time. Exceeded → accept returns 402 with "workspace full". Generator stays valid; retry works after seat freed or plan upgraded.

**Billing:**
- Stripe webhook updates `workspaces.plan_status` when admin's subscription changes
- `past_due` → `past_due_since` stamped, dashboard shows red banner. 7-day grace. Everything keeps working.
- `past_due_since + 7d < now()` or status `canceled` → workspace frozen:
  - Admin dashboard: read-only except a "Reactivate" CTA that opens Stripe Portal
  - `workspace-invite`, `update-member`, `accept-invite` all return 402
  - Existing members' `accept-invite` they've already done stays — they still appear as members
  - New entitlement JWT for existing members includes `workspace_plan_status='canceled'` — side panel shows persistent banner "Your workspace subscription has ended"

**Admin disconnects Jira:**
- Confirmation dialog listing the consequences
- On confirm: `workspace_integrations` row deleted
- Members' next ticket-create attempt fails with "Your workspace's Jira connection was removed"
- Reconnect any time. If new cloudId differs from old one, warn that existing client project assignments won't resolve on the new site — admin must update each client's assigned project.

**Member removal:**
- Deletes `workspace_members` row
- Member loses B2B mode within 24h (next entitlement fetch)
- Their local Jira OAuth tokens stay in their browser — harmless, they just can't file to the workspace project anymore

**Ownership transfer:**
- Owner-only action
- New owner must be an existing admin in the same workspace
- Swaps the `workspaces.owner_email` pointer

**Workspace deletion:**
- Owner only
- Soft-delete (`deleted_at` set)
- All members drop to B2C-paywall state on next entitlement fetch
- Hard purge of rows scheduled 30 days after `deleted_at` (cron job outside v1 scope; manual for now)

---

## 10. Security & privacy notes

- **Jira OAuth tokens stay client-side per user.** Backend never holds Jira tokens. Each member authenticates to Jira themselves via the pinned OAuth app.
- **Workspace only stores `cloud_id`, `site_name`, `site_url`** — enough to configure other members' extensions, not enough to act on Jira on their behalf.
- **Invite tokens** are 32-byte random, base64url-encoded (~43 chars). Not predictable, not brute-forceable. Stored in Postgres as the source of truth.
- **Allowlist enforcement** happens in `accept-invite` against the Google-verified email from the caller's ID token. Leaked links can't be redeemed by outsiders.
- **Seat check** uses `count(*) for update` inside a transaction to prevent races where two invitees accept simultaneously past the limit.
- **Cross-workspace isolation:** every query scoped by `workspace_id`; RLS policies on all workspace tables restrict read to members of that workspace.

---

## 11. Out of scope, tracked separately

- Productive integration for B2B (API-key-based, no OAuth; different credential story)
- GitHub integration for B2B (locked repo per client)
- SSO / SCIM
- Per-user activity logs and workspace audit trail
- Email delivery for invites (opt-in future enhancement — link generation is built now, email is added later)
- Multi-workspace per user
- Per-seat overage billing
- Hard-delete cron (manual for the first handful of customers)

---

## 12. Build order (to be elaborated in the implementation plan)

1. **Backend foundation** — migrations, edge functions, entitlement JWT extension
2. **Extension: admin first-run setup** + **admin dashboard** (on top of completed backend)
3. **Extension: invite activation flow** + **marketing `/invite` page** + `externally_connectable`
4. **Extension: side-panel role gating** (client-mode filtering, employee pre-fill)
5. **Stripe Agency product setup + webhook mapping to `workspaces.plan_status`**
6. **QA pass** — matrix of role × plan_status scenarios, invite edge cases, ownership transfer, deletion

---

## 13. Resume pointer

Design approved 2026-04-16 after brainstorming session. Foundation branch `feat/paywall` is not merged yet — B2B implementation branches off `feat/paywall` when it starts, not off `main` or `feature/jira-integration`. The Jira OAuth plumbing currently sitting uncommitted on `feature/jira-integration` (`jira-oauth.ts`, manifest permission updates, pinned `key`) gets committed to that branch and will ride along when both branches eventually reach `main`.
