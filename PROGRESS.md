# B2B Workspaces — Progress

**Last updated:** 2026-04-16
**Spec:** `docs/superpowers/specs/2026-04-16-b2b-workspaces-design.md`
**Open questions:** `QUESTIONS.md` §B2B-1 through §B2B-22

---

## TL;DR

- **Backend:** done and deployed to Supabase (`glitches`). Migration applied, 15 edge functions live.
- **Stripe:** Agency product + monthly price created in test mode, secret wired.
- **Extension admin dashboard:** built (`pages/admin/`) — first-run setup + full dashboard.
- **Marketing invite page:** built (`marketing-site/invite.html`) — awaiting deploy.
- **Side-panel role gating:** minimal — `role=client` hides GitHub settings.
- **Blocker for end-to-end:** Jira OAuth handlers need to merge from `feature/jira-integration`.

---

## Branch layout

| Branch | Purpose | Status |
|---|---|---|
| `main` | Baseline (pre-paywall, pre-jira, pre-B2B) | untouched |
| `feat/paywall` | Supabase backend + Google sign-in + entitlement JWT + Stripe + device cap | landed base, awaiting merge to `main` |
| `feature/jira-integration` | Jira OAuth 2.0 (3LO) with PKCE — foundation helpers | pushed `566d95f`, awaiting merge |
| `feature/b2b-workspaces` | B2B workspace system (this branch) — branched off `feat/paywall` | pushed, 3 commits |

**Merge plan** (eventually):
1. `feat/paywall` → `main`
2. `feature/jira-integration` → rebase on `main` → `main`
3. `feature/b2b-workspaces` → rebase on `main` (which now has both) → `main`

---

## What was decided (from brainstorming — see spec for details)

- **Scope:** Jira only at launch (Productive + GitHub B2B deferred)
- **Tenancy:** one workspace per company, multi-admin supported
- **Billing:** separate Stripe "Agency" plan ($49/mo test-mode), 10 bundled seats
- **Roles:**
  - `admin` — full UI + admin dashboard
  - `employee` — full B2C UI, Jira cloudId pre-filled from workspace
  - `client` — locked to one Jira project, stripped UI
- **Seats:** non-admin members count equally; consumed on redemption
- **Invites:** email-allowlist link, one link per batch, admin can revoke
- **Admin dashboard:** in-extension at `chrome-extension://<id>/admin/index.html` (no separate web app)
- **Storage:** Jira OAuth tokens per-user client-side; workspace stores only cloudId + display fields

---

## Commits on `feature/b2b-workspaces`

### 1. `6de6dd6` — backend foundation

**Database migration `0005_workspaces.sql`:**
- `workspaces` (tenant, plan_status mirrors Stripe, soft-delete via deleted_at)
- `workspace_members` (composite PK, role check, unique(email) enforces 1 workspace per user, client-requires-project check)
- `workspace_integrations` (one Jira site per workspace, cloudId + display fields only, no tokens)
- `workspace_invites` (email-allowlisted link, lowercased allowed_emails[], consumed_by_email[] for atomic multi-use tracking)

**Edge functions (13 new, 2 updated):**
- `create-workspace`, `workspace-config`
- `workspace-invite`, `accept-invite`, `revoke-invite`
- `list-workspace-members`, `list-workspace-invites`
- `update-member`, `remove-member`
- `connect-workspace-jira`, `disconnect-workspace-jira`
- `transfer-ownership`, `delete-workspace`
- `entitlement` (extended with workspace claims)
- `stripe-webhook` (propagates status to owner's workspace)

**Shared helpers (`_shared/workspaces.ts`):**
- `getCallerMembership`, `requireAdmin`, `requireOwner`, `countSeats`, `isWorkspaceFrozen`
- `normalizeEmails`, `generateInviteToken` (32-byte base64url)
- `WorkspaceError` with `httpStatus` for unified error handling

**Entitlement JWT extended:**
- Added `workspace_id`, `workspace_role`, `workspace_plan_status`, `workspace_cloud_id`, `workspace_site_name`, `workspace_site_url`, `assigned_jira_project_key`, `assigned_jira_project_name`, `is_workspace_owner`
- `plan` now includes `'agency'`
- `/entitlement` resolves workspace context and prefers workspace status over personal subscription (except when workspace canceled)
- `jwt.test.ts` covers B2C + B2B client round-trip + tampering rejection

**Stripe webhook:**
- Updates `workspaces.plan_status` on Agency-plan subscription events
- Stamps `past_due_since` on the transition into past_due (drives 7-day grace math)

### 2. `1659b0a` — Agency price ID gating

- `create-workspace` requires `STRIPE_AGENCY_PRICE_ID` env var + matching `sub.price_id`
- `stripe-webhook` only mirrors status to workspace if the changed subscription is the Agency plan (prevents personal-plan cancellation from freezing the workspace)

### 3. `24f0e60` — UI layer

**Chrome extension manifest:**
- Added `externally_connectable` for marketing `/invite` page
- Added Atlassian hosts (`auth.atlassian.com`, `api.atlassian.com`)

**New page `pages/admin/`:**
- First-run setup wizard (workspace name + "Sign in with Atlassian")
- Dashboard sections: Workspace, Jira connection, Members, Invites, Danger zone
- Workspace API client that proxies through background (Google tokens never in admin-page runtime)
- Strict reuse of `@extension/ui` primitives + existing CSS tokens

**Marketing `marketing-site/invite.html`:**
- Reads `?token=` from URL
- Tries `chrome.runtime.sendMessage` with `externally_connectable` to hand off token
- Falls back to Web Store install CTA + `localStorage` stash for post-install pickup
- Dark theme matching extension, friendly error per accept-invite failure mode

**Background service worker (`chrome-extension/src/background/workspace.ts`):**
- `relayWorkspaceApi` — proxies admin API calls, attaches Google access token
- `activateInvite` — accept-invite handshake; wipes entitlement cache on success
- `fetchWorkspaceJiraProjects` — uses admin's local Jira token to list projects for invite form
- `onMessageExternal` listener for `ACCEPT_INVITE_FROM_PAGE` + `OPEN_SIDE_PANEL`

**Shared types (`packages/shared/lib/workspace-types.ts`):**
- `WorkspaceRole`, `WorkspaceSummary`, `WorkspaceMemberRow`, `WorkspaceInviteRow`, `WorkspaceConfigResponse`, `WorkspaceApiMethod`, message types

**Side panel role gating:**
- `useWorkspaceRole()` hook reads workspace context from cached JWT claims, subscribes to storage changes
- `HomeView` hides GitHub Token / Repositories / Auto-fix settings rows when `role=client`
- `backendClient.Entitlement` extended with workspace fields

**Options page `WorkspaceCard`:**
- Admin → "Open admin dashboard" button
- Employee → workspace banner ("Jira preconfigured to …")
- Client → card hidden entirely (role-gated)
- B2C → placeholder "got an invite link?" message

---

## Deployed state

### Stripe (test mode)
- Product `prod_ULPCaCHlkurf5q` — "Visual Issue Reporter — Agency"
- Price `price_1TMiOnQjx6kIN0NYkSPsp5AC` — $49/mo, `lookup_key=agency_monthly`, `metadata.bundled_seats=10`
- Supabase secret `STRIPE_AGENCY_PRICE_ID` set

### Supabase (project `glitches`, ref `hbieoplhrwygajqripla`)
- Migration `0005_workspaces.sql` applied
- All 15 edge functions ACTIVE
  - `entitlement` → v7 (workspace claims + agency plan)
  - `stripe-webhook` → v3 (agency-gated workspace status mirror)
  - 13 new workspace functions at v1

### Git
- `feature/jira-integration` pushed: OAuth foundation (`566d95f`)
- `feature/b2b-workspaces` pushed: 3 commits (`6de6dd6`, `1659b0a`, `24f0e60`)

---

## What still needs to happen before launch

### High-priority (blockers)

1. **Merge `feature/jira-integration` into the eventual main/B2B branch.** The admin "Sign in with Atlassian" button sends `START_JIRA_OAUTH` — those handlers live on the jira-integration branch. Without the merge, first-run setup and Jira reconnection in the dashboard don't work.
   - When merging: adopt paywall's pinned `key` (ID `ielbfjojg...`) — update Atlassian OAuth callback URL to `https://ielbfjojgjecgfkhojnmlcmfgfldjaji.chromiumapp.org/`.

2. **Deploy `marketing-site/invite.html`** to `visual-issue-reporter.studionope.nl/invite`. Currently hard-coded in the edge functions. Needs a rewrite rule on hosting or rename to `invite/index.html`.

3. **Side-panel create-issue flow for `role=client`.** Currently still posts to `CREATE_ISSUE` (GitHub). Needs a branch that bypasses repo selector and calls `CREATE_JIRA_ISSUE` with the claims' `assigned_jira_project_key`.

### Medium-priority

4. **Seat-limit race in `accept-invite`.** 1-off overshoot possible under concurrent activations. Add a Postgres trigger or serializable transaction before real volume.

5. **Seed script for workspaces** (`backend/scripts/seed-workspace.ts`) mirroring `mint-keys.ts` — lets you test without the full Stripe → sign-in path.

6. **Entitlement auto-refresh on role change.** Current 24h JWT TTL means a demoted employee still acts as one for up to a day.

7. **Hard-delete cron** for soft-deleted workspaces after 30 days.

### Lower-priority

8. Productive + GitHub B2B support (out of scope for launch).
9. Email delivery for invites (currently copy-link-only).
10. Multi-site Atlassian picker during admin first-run.
11. RLS policies (currently all auth goes through edge functions only).
12. Billing transfer automation on ownership transfer.

All questions tracked individually in `QUESTIONS.md` §B2B-1 through §B2B-22.

---

## How to test (once Jira OAuth merge lands)

### 1. Set up a test admin

Via Stripe test-mode checkout:
```
# In marketing-site/pricing.html (after adding Agency option)
# OR via Stripe Dashboard → Customers → create + subscribe to Agency price
```

Or manually seed:
```sql
-- As service-role in Supabase SQL editor
insert into subscriptions (stripe_subscription_id, account_email, stripe_customer_id, status, price_id, current_period_end)
values ('sub_test_1', 'admin@example.com', 'cus_test_1', 'trialing', 'price_1TMiOnQjx6kIN0NYkSPsp5AC', now() + interval '7 days');
```

### 2. Admin first-run

1. Install extension (unpacked, built from `dist/`)
2. Open side panel, sign in with Google using the admin's email
3. Side panel shows paywall-passed state (plan=agency)
4. Navigate to `chrome-extension://<id>/admin/index.html` (or click Workspace card → Open admin dashboard — will appear after workspace exists)
5. First-run shows: name input + "Sign in with Atlassian" button
6. Click → Atlassian consent → back → "Create workspace"
7. Dashboard renders

### 3. Generate an invite

1. Dashboard → Invites → pick role (client or employee)
2. For client: pick a project from the dropdown (pulled from admin's Jira via their local OAuth token)
3. Enter comma-separated emails
4. Click "Generate invite link" → copy the URL

### 4. Invitee activation

1. Paste invite URL into another browser profile (or incognito)
2. If extension not installed: page shows install CTA
3. Install → open invite URL again → extension receives token via externally_connectable → activates
4. If email matches allowlist: user becomes member
5. Side panel reopens with role-appropriate UI

---

## File layout reference

```
backend/supabase/
├── migrations/0005_workspaces.sql
└── functions/
    ├── _shared/
    │   ├── workspaces.ts          (types + auth helpers)
    │   ├── http.ts                (json + errorResponse)
    │   └── jwt.ts                 (extended claims)
    ├── create-workspace/
    ├── workspace-config/
    ├── workspace-invite/
    ├── accept-invite/
    ├── revoke-invite/
    ├── list-workspace-members/
    ├── list-workspace-invites/
    ├── update-member/
    ├── remove-member/
    ├── connect-workspace-jira/
    ├── disconnect-workspace-jira/
    ├── transfer-ownership/
    ├── delete-workspace/
    ├── entitlement/               (updated)
    └── stripe-webhook/            (updated)

pages/admin/                        (new)
├── package.json, tsconfig.json, tailwind.config.ts, vite.config.mts
├── index.html
└── src/
    ├── index.tsx, index.css
    ├── AdminApp.tsx               (shell — routes loading/error/signed-out/no-workspace/ready)
    ├── FirstRunSetup.tsx          (name + Jira OAuth)
    ├── Dashboard.tsx              (composes sections)
    ├── lib/
    │   ├── workspaceApi.ts        (proxy client)
    │   └── useWorkspace.ts        (state hook)
    └── sections/
        ├── WorkspaceSection.tsx
        ├── JiraSection.tsx
        ├── MembersSection.tsx
        ├── InvitesSection.tsx
        └── DangerZone.tsx

chrome-extension/src/background/
├── workspace.ts                    (new — relay + invite activation)
└── index.ts                        (updated — message handlers + onMessageExternal)

marketing-site/
└── invite.html                     (new — landing page)

packages/shared/lib/
└── workspace-types.ts              (new)

pages/side-panel/src/auth/
└── useWorkspaceRole.ts             (new)

pages/options/src/cards/
└── WorkspaceCard.tsx               (rewritten — role-aware)
```
