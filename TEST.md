# Testing the Extension — B2B workspaces

End-to-end test walkthrough for the merged B2B workspaces build
(`feature/b2b-workspaces` after merging `feature/jira-integration`).

Companion doc: [PROGRESS.md](PROGRESS.md) for build state; [QUESTIONS.md](QUESTIONS.md)
for known gaps.

---

## 0. Update the Atlassian OAuth callback URL first

**Critical:** the merge swapped the extension ID from the earlier `edkooloob...`
pin (on `feature/jira-integration`) to paywall's pinned `ielbfjojg...`.

Go to [developer.atlassian.com/console/myapps](https://developer.atlassian.com/console/myapps/)
→ your app → **Authorization → OAuth 2.0 (3LO) → Callback URL**, change from:

```
https://edkooloobgaelgndnlgmonhgpgpcfepa.chromiumapp.org/
```

to:

```
https://ielbfjojgjecgfkhojnmlcmfgfldjaji.chromiumapp.org/
```

Without this, "Sign in with Atlassian" returns `redirect_uri_mismatch`.

---

## 1. Load the extension

1. Make sure `dist/` is fresh: `pnpm build`
2. Chrome → `chrome://extensions` → toggle **Developer mode** on
3. Click **Load unpacked** → select `Z:/Studio-nope/visual-issue-reporter/dist/`
4. Verify the ID shown is `ielbfjojgjecgfkhojnmlcmfgfldjaji`

If you already had an older unpacked build loaded, remove it first.

---

## 2. Sign in + create a test Agency subscription

You need an Agency subscription on your Google account's email. Two paths —
pick whichever is faster.

### Option A — Stripe test checkout (slower, tests full flow)

Requires your Stripe webhook to be live and pointing at
`https://hbieoplhrwygajqripla.supabase.co/functions/v1/stripe-webhook`.
Generate a checkout session:

```bash
stripe checkout sessions create \
  --success-url "https://visual-issue-reporter.studionope.nl/success.html" \
  --cancel-url "https://visual-issue-reporter.studionope.nl/cancelled.html" \
  --mode subscription \
  -d "line_items[0][price]=price_1TMiOnQjx6kIN0NYkSPsp5AC" \
  -d "line_items[0][quantity]=1" \
  -d "customer_email=YOUR_EMAIL@example.com" \
  -d "subscription_data[trial_period_days]=7"
```

Open the returned URL, pay with test card `4242 4242 4242 4242` / any future
expiry / any CVC. Stripe webhook fires → `subscriptions` row lands.

### Option B — direct SQL seed (fastest, skips checkout + webhook)

Open [Supabase Studio SQL editor](https://supabase.com/dashboard/project/hbieoplhrwygajqripla/sql/new)
and run (replace the email):

```sql
insert into accounts (email) values ('YOUR_EMAIL@example.com')
  on conflict do nothing;

insert into subscriptions (
  stripe_subscription_id, account_email, stripe_customer_id,
  status, price_id, current_period_end, trial_end, cancel_at_period_end
) values (
  'sub_seed_test_1',
  'YOUR_EMAIL@example.com',
  'cus_seed_test_1',
  'trialing',
  'price_1TMiOnQjx6kIN0NYkSPsp5AC',
  now() + interval '7 days',
  now() + interval '7 days',
  false
) on conflict (stripe_subscription_id) do update
  set status = excluded.status,
      current_period_end = excluded.current_period_end;
```

Now when you sign in with that Google email, `/entitlement` sees the active
Agency subscription.

---

## 3. Sign in + first-run setup

1. Click the extension icon → side panel opens → paywall view.
2. Click **Continue with Google** → pick the email you seeded above.
3. Side panel unlocks (shows the empty state: "Connect a platform").
4. Open the admin page directly in a new tab:
   ```
   chrome-extension://ielbfjojgjecgfkhojnmlcmfgfldjaji/admin/index.html
   ```
5. First-run wizard shows: "Set up your workspace" → type a name → click
   **Sign in with Atlassian**.
6. Atlassian consent page → **Allow** → redirect back.
7. Click **Create workspace** → dashboard opens.

Right-click extension icon → **Options** — now the **Workspace** card renders
with an "Open admin dashboard" button for future visits.

---

## 4. Test the invite flow

In the admin dashboard:

1. **Invites** section → role = **Client** → pick a Jira project from the dropdown
   → paste one or more emails → click **Generate invite link**.
2. The invite row appears with a **Copy link** button. The URL is
   `https://visual-issue-reporter.studionope.nl/invite?token=...`.
3. **Caveat:** that URL depends on the marketing site being deployed with an
   `/invite` route — it isn't yet (QUESTIONS §B2B-22). Until then, test the
   activation path directly:

### Manual activation (no marketing page needed)

1. Copy just the `token` value from the generated URL.
2. Switch to another Chrome profile (so it's a different Google account) or
   sign out and sign in as the second email you added to the invite.
3. Install the extension in that profile.
4. Open DevTools on any tab, run in the console:
   ```js
   chrome.runtime.sendMessage(
     'ielbfjojgjecgfkhojnmlcmfgfldjaji',
     { type: 'ACCEPT_INVITE_FROM_PAGE', token: 'PASTE_TOKEN_HERE' },
     console.log
   );
   ```
5. Should log `{ ok: true, workspaceName: '...', role: 'client' }`.
6. Open the side panel in that profile — the Connectors card shows only Jira
   (GitHub + Productive rows hidden for `role=client`).

---

## 5. Smoke-check the cached entitlement

In the side-panel DevTools console (on the admin or client profile):

```js
chrome.storage.local.get('auth.entitlementCache', r =>
  console.log(r['auth.entitlementCache'].claims),
);
```

Expected for admin:
- `workspace_role: 'admin'`
- `workspace_id: '<uuid>'`
- `workspace_cloud_id: '<cloudId>'`
- `is_workspace_owner: true`
- `plan: 'agency'`
- `status: 'trialing'` (or `'active'`)

Expected for client:
- `workspace_role: 'client'`
- `assigned_jira_project_key: 'PROJ'`
- `assigned_jira_project_name: '<your project>'`
- `workspace_cloud_id: '<cloudId>'`

---

## 6. Quick sanity checks via SQL

In Supabase Studio:

```sql
-- Did the workspace get created?
select id, name, owner_email, plan_status, seat_limit, created_at
from workspaces order by created_at desc limit 5;

-- Members?
select workspace_id, email, role, assigned_jira_project_key, joined_at
from workspace_members order by joined_at desc limit 10;

-- Invites?
select id, workspace_id, role, assigned_jira_project_key, allowed_emails,
       consumed_by_email, revoked_at, created_at
from workspace_invites order by created_at desc limit 10;

-- Jira site stored?
select workspace_id, cloud_id, site_name, connected_by_email
from workspace_integrations;
```

---

## What you can't test end-to-end yet

Logged in QUESTIONS.md — flagged here so you don't waste time:

- **Marketing `/invite` page** is not deployed (QUESTIONS §B2B-22). Use the
  manual-activation workaround above.
- **Create-issue flow for `role=client`** still posts to GitHub (QUESTIONS §B2B-16).
  The Connectors filter and dashboard work end-to-end, but a client actually
  filing a bug report needs more work before it routes to Jira.
- **Stripe webhook → workspace status sync** only works if the Stripe webhook
  endpoint is configured to point to
  `https://hbieoplhrwygajqripla.supabase.co/functions/v1/stripe-webhook` and
  signs with the `STRIPE_WEBHOOK_SECRET` env var set in Supabase. Check
  **Stripe Dashboard → Developers → Webhooks**.
- **Multi-site Atlassian picker** — if your Atlassian account has access to
  multiple Jira sites, the first-run setup auto-picks the first one (QUESTIONS
  §B2B-7).

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| "Sign in with Atlassian" → `redirect_uri_mismatch` | Atlassian callback URL not updated | See step 0 above |
| Side panel stuck on paywall after sign-in | No matching subscription row in Supabase | Re-run the seed SQL; confirm email matches your Google account exactly (lowercased) |
| Admin dashboard shows "Loading workspace…" forever | Google token wasn't attached (background not signed in, or rate-limited) | Sign out + back in; check service-worker console in `chrome://extensions` for errors |
| First-run → Create workspace fails `no_agency_subscription` | `price_id` in `subscriptions` doesn't match `STRIPE_AGENCY_PRICE_ID` | Confirm the Supabase secret: `supabase secrets list` should show `STRIPE_AGENCY_PRICE_ID=price_1TMiOnQjx6kIN0NYkSPsp5AC` |
| Admin dashboard → "Project" dropdown empty | Admin hasn't connected Jira yet, or the local OAuth token expired | Reconnect Jira from the dashboard's **Jira connection** card |
| Client activation → `email_not_allowed` | Signed-in Google email doesn't match any address on the invite allowlist | Check `workspace_invites.allowed_emails` in SQL; emails are lowercased |
| Client activation → `already_in_workspace` | This Google account is already in another workspace | In SQL: `delete from workspace_members where email = 'test@example.com';` to reset |
| Service worker errors about `identity.launchWebAuthFlow` | Extension missing `identity` permission — should be there after the merge | Confirm in `chrome://extensions` → Details → Permissions includes "Identity" |

---

## Reset between tests

Common full reset for repeating the admin-first-run path:

```sql
-- Wipe your test data (replace the email)
delete from workspace_invites where created_by_email = 'YOUR_EMAIL@example.com';
delete from workspace_members where email = 'YOUR_EMAIL@example.com';
delete from workspace_integrations
  where workspace_id in (select id from workspaces where owner_email = 'YOUR_EMAIL@example.com');
delete from workspaces where owner_email = 'YOUR_EMAIL@example.com';
```

Then reload the extension and repeat step 3.
