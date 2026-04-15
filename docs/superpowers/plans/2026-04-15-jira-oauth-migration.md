# Jira OAuth 2.0 (3LO) migration plan

**Date:** 2026-04-15
**Branch suggestion:** `feature/jira-oauth`
**Status:** Planning — no code written yet
**Context resumed from:** conversation on Jira comment mode + B2B shared-token question

---

## 1. Why we're doing this

We're moving Jira auth from **per-user API tokens** (email + token stored in extension storage) to **OAuth 2.0 (3LO)**. Reasons:

- **B2B constraint** — customers want an admin-provisioned flow where end-users just sign in. API tokens can only be created by the user themselves; admins cannot mint tokens on behalf of others (Atlassian security rule). OAuth 3LO is the officially supported multi-user pattern.
- **Attribution** — Comment author, reporter, and assignee all require a real Jira `accountId`. API tokens work but force every user to generate their own. OAuth 3LO gives each user a real identity with one consent click, no token management.
- **Revocable, scoped, standard** — OAuth tokens rotate (refresh tokens), can be scoped narrowly (`write:jira-work`), and revoke cleanly if a user leaves.

API tokens are not going away immediately — classic tokens remain until May 2026 per Atlassian's deprecation. This migration is forward-looking but not yet urgent.

---

## 2. What the user sees

**Today:**
1. Settings → Jira → enter domain + email + API token → test → save.
2. Extension authenticates with HTTP Basic auth using those credentials.

**After:**
1. Settings → Jira → click **Sign in with Atlassian**.
2. Atlassian consent page opens in a new tab: "Visual Issue Reporter wants to access your Jira site…"
3. User clicks Allow → redirected back → extension has tokens.
4. No fields to fill in. Domain is discovered from the accessible-resources endpoint.

B2B invite-link story (future, not in this plan): admin customizes a URL, client clicks → extension installs → lands on the Jira tab with the Sign in button → one click → ready to file.

---

## 3. Architecture

### 3.1 OAuth 2.0 (3LO) flow overview

Standard authorization code flow with PKCE:

```
[extension]                                              [auth.atlassian.com]
    |  1. open authorize URL (with PKCE challenge)           |
    | -------------------------------------------------->    |
    |                                                         |
    |  2. user consents; redirect with `code`                |
    | <--------------------------------------------------    |
    |                                                         |
    |  3. POST /oauth/token (code + verifier)                |
    | -------------------------------------------------->    |
    |                                                         |
    |  4. access_token + refresh_token                       |
    | <--------------------------------------------------    |
    |                                                         |
    |  5. GET /oauth/token/accessible-resources              |
    | --------------------------------------------------> (api.atlassian.com)
    |                                                         |
    |  6. [{cloudId, url, name, scopes}]                     |
    | <--------------------------------------------------    |
    |                                                         |
    |  7. API calls via                                       |
    |     https://api.atlassian.com/ex/jira/{cloudId}/rest   |
    | -------------------------------------------------->    |
```

Why PKCE: Chrome extensions can't safely hold a client secret. PKCE replaces the secret with a per-flow code verifier/challenge.

### 3.2 Endpoint base change

- **Today:** `https://{domain}/rest/api/3/…` with Basic auth header
- **After:** `https://api.atlassian.com/ex/jira/{cloudId}/rest/api/3/…` with `Authorization: Bearer {access_token}`

`{cloudId}` is returned by `GET https://api.atlassian.com/oauth/token/accessible-resources`. A user may have access to multiple sites — we'll pick the one matching the stored preference or prompt the user to pick if there's more than one.

### 3.3 Scopes (minimum needed)

- `read:jira-work` — read projects, issues, users, priorities, epics
- `write:jira-work` — create issues, add comments, upload attachments
- `read:jira-user` — user lookup for assignee / mention picker
- `offline_access` — required to get a refresh token

### 3.4 Token storage

`chrome.storage.local`:

- `jiraOauthAccessToken` — JWT-like bearer, ~1 hour lifetime
- `jiraOauthRefreshToken` — rotating, ~90 day lifetime
- `jiraOauthExpiresAt` — epoch ms when access token expires
- `jiraCloudId` — resolved cloud site id
- `jiraCloudUrl` — base URL of the site (for constructing `browse` URLs)
- `jiraCloudName` — display name ("my-company.atlassian.net")

Remove on disconnect: these + any legacy `jiraDomain`, `jiraEmail`, `jiraToken`, `jiraUser`.

### 3.5 Refresh policy

On every `jiraFetch`: if `Date.now() >= expiresAt - 60s`, refresh before issuing the call. Serialize refreshes with a promise lock to avoid thundering herd during concurrent calls. If refresh returns 401/invalid_grant, wipe tokens and surface a re-auth prompt in the UI.

---

## 4. Pre-work: register the OAuth app

**Owner:** one person (Bas) does this once.

1. Go to `https://developer.atlassian.com/console/myapps/`
2. Create app → "OAuth 2.0 integration" → name: "Visual Issue Reporter"
3. Set **permissions**: Jira API with the scopes listed in §3.3
4. Set **Callback URL** to the extension redirect: `https://<extension-id>.chromiumapp.org/`
   - Chrome provides this via `chrome.identity.getRedirectURL()`
   - The `<extension-id>` is stable after the extension is published to the Web Store but changes in local dev. For dev, also allow `https://<dev-extension-id>.chromiumapp.org/`.
5. Save and record:
   - `JIRA_OAUTH_CLIENT_ID` — public, ship in code
   - No client secret (PKCE flow uses none)
6. Add `JIRA_OAUTH_CLIENT_ID` to the `.env` file and wire through `@extension/env` to background + side-panel.

---

## 5. Implementation steps

Ordered. Each is a natural commit boundary.

### Step 1 — Shared config + env wiring

**Files:**
- `.env` — add `JIRA_OAUTH_CLIENT_ID=...`
- `packages/env/lib/…` — expose it typed
- `packages/shared/lib/jira-oauth-constants.ts` (new) — auth URL, token URL, resources URL, scopes list

**Acceptance:** `import { JIRA_OAUTH_CLIENT_ID } from '@extension/env'` works in background + side-panel.

### Step 2 — Background OAuth handlers

**File:** `chrome-extension/src/background/jira-oauth.ts` (new)

Functions:

```ts
handleStartJiraOauth()       // kicks off the flow, opens authorize URL via chrome.identity.launchWebAuthFlow
handleFinishJiraOauth(code)  // exchanges code for tokens, fetches accessible-resources, stores everything
handleRefreshJiraToken()     // internal — refresh if near-expiry
handleJiraOauthStatus()      // returns { connected, displayName, site } for the UI
handleDisconnectJiraOauth()  // wipes tokens
```

PKCE helpers: `generateCodeVerifier()`, `generateCodeChallenge(verifier)`.

**Message types (shared):** `START_JIRA_OAUTH`, `FINISH_JIRA_OAUTH`, `CHECK_JIRA_OAUTH_STATUS`, `DISCONNECT_JIRA_OAUTH`. Add to `packages/shared/lib/jira-types.ts` and `JiraMessage` union.

**Acceptance:** calling `START_JIRA_OAUTH` from the side panel opens Atlassian consent, user approves, tokens land in storage, status handler returns `{ connected: true }`.

### Step 3 — Rewrite jiraFetch to use OAuth

**File:** `chrome-extension/src/background/jira.ts`

Replace the existing `jiraFetch` helper. New behavior:

1. Read `jiraOauthAccessToken`, `jiraOauthExpiresAt`, `jiraCloudId`
2. If missing → throw "Not connected"
3. If expired/near-expiry → call `handleRefreshJiraToken()`; update storage; continue
4. Compose URL as `https://api.atlassian.com/ex/jira/{cloudId}{path}`
5. Set `Authorization: Bearer {accessToken}`

All existing call sites keep their paths (`/rest/api/3/project`, etc.) — only the host and auth change.

Attachment upload currently uses raw `fetch()` with Basic auth (in `handleCreateJiraIssue` and `handleAddJiraComment`). These also need to switch to `api.atlassian.com/ex/jira/{cloudId}/rest/api/3/issue/{key}/attachments` with a Bearer header.

**Acceptance:** all existing Jira features (fetch projects, create issue, add comment, fetch epics, fetch assignees, upload screenshot, upload recording) still work end-to-end with OAuth tokens.

### Step 4 — Side panel: direct `fetch()` call sites

These components bypass the background and hit Jira directly:

- `pages/side-panel/src/components/JiraProjectSelect.tsx` — uses stored domain + email + token for a direct call
- `pages/side-panel/src/components/JiraEpicSelect.tsx` — same pattern
- `pages/side-panel/src/components/JiraIssueSelect.tsx` — same (ours, new)
- `pages/side-panel/src/components/MentionInput.tsx` — same (ours, new)

They all need to:
- Read `jiraOauthAccessToken` + `jiraCloudId` instead of domain/email/token
- Call background to refresh if expired
- Use `https://api.atlassian.com/ex/jira/{cloudId}/…` with Bearer

**Option A:** leave the direct-fetch pattern, add a small `sidepanelJiraFetch()` helper that handles refresh + bearer + base URL.
**Option B:** move all these calls through background messages (cleaner, slower round-trip, more refactor).

Recommend A for this migration — minimal blast radius.

**New helper:** `pages/side-panel/src/lib/jiraFetch.ts`

**Acceptance:** ticket picker, epic picker, project picker, mention picker all work without domain/email/token in storage.

### Step 5 — Options page: replace Jira card

**File:** `pages/options/src/cards/JiraCard.tsx`

Current: three inputs (domain, email, token) + Test + Save.
New: single **Sign in with Atlassian** button when disconnected. When connected, show site name, user display name, and a **Sign out** button.

Copy the pattern from how Productive or GitHub handle their connected state in the existing cards.

**Acceptance:** user can connect and disconnect entirely from the options UI; no hand-entered secrets.

### Step 6 — Onboarding step

**File:** `pages/onboarding/src/steps/ProductiveSetupStep.tsx` is a good template. There's an equivalent Jira onboarding step? Check `pages/onboarding/src/`.

Replace any token-entry flow with the same "Sign in with Atlassian" button.

**Acceptance:** new users finish onboarding without ever seeing an API token field.

### Step 7 — Migration shim for existing users

Users on the current build have `jiraDomain` + `jiraEmail` + `jiraToken` in storage. After this migration:

1. On extension boot, check: if `jiraToken` exists but no `jiraOauthRefreshToken` → surface a one-time banner in the side panel: **"Jira auth has changed — sign in again"**
2. Clear the legacy keys only after successful OAuth connect
3. Optional: leave a small breadcrumb in `chrome.storage.local.jiraLegacyMigrated = true` so we can skip the banner next session

**Acceptance:** existing users are clearly told to re-auth, nothing silently breaks.

### Step 8 — Domain selection when multiple sites

`accessible-resources` can return multiple Jira sites. Pick logic:

- If exactly one → auto-select
- If multiple → render a picker after OAuth completes: "Which Jira site would you like to use?"

Store the choice in `jiraCloudId` + `jiraCloudUrl` + `jiraCloudName`. Offer a "switch site" option in settings.

**Acceptance:** multi-site users can choose + switch without re-authing.

### Step 9 — Remove legacy code paths

After everything works, remove:

- `handleValidateJiraToken` (the old API-token validator)
- Email/token inputs anywhere they appear
- Any docs referencing "API token" for Jira
- The `jiraDomain` / `jiraEmail` / `jiraToken` storage keys (after a sunset period — at least one release)

### Step 10 — Attachment upload specifics

The user-attachments pattern (used for GitHub recordings via `declarativeNetRequest`) is GitHub-specific and doesn't apply here. Jira's `/rest/api/3/issue/{key}/attachments` endpoint accepts multipart uploads directly via `fetch()` + Bearer — no cookie injection needed. Verify the existing upload flow still works after the switch.

**Acceptance:** screenshot and video upload to Jira tickets still succeed under OAuth.

---

## 6. Manifest + permissions changes

`chrome-extension/manifest.json`:

- **Add** `"identity"` to `permissions` — needed for `chrome.identity.launchWebAuthFlow`
- **Add** `https://auth.atlassian.com/*` and `https://api.atlassian.com/*` to `host_permissions`
- **Remove** any Atlassian host pattern (like `*.atlassian.net`) that's only there for Basic auth direct calls — but double-check whether any code still needs it (some docs/help links?). Keep if in doubt.

Re-test the extension builds and loads with the new permissions.

---

## 7. Testing checklist

Run through these in order on `feature/jira-oauth`:

- [ ] Fresh install (no storage) → Sign in → consent → tokens saved
- [ ] Fetch projects, epics, assignees, priorities work
- [ ] Create issue with title + description → success, issue opens in Jira
- [ ] Add comment to existing issue with @mention → success, mention notifies
- [ ] Upload screenshot + video to both create and comment flows
- [ ] Let access token expire (manually bump `jiraOauthExpiresAt` in storage); make a request; verify auto-refresh
- [ ] Disconnect → storage wiped → sign-in button re-appears
- [ ] Multi-site Atlassian account → site picker works
- [ ] Legacy user (manually seed `jiraToken` + no OAuth) → migration banner shows
- [ ] Verify manifest changes don't break Chrome Web Store listing (permissions justification copy may need updating)

---

## 8. Risks and open questions

1. **Client secret in a Chrome extension** — Atlassian's OAuth 2.0 docs historically assumed a server-side client. We're using PKCE + public client. Confirm Atlassian's current console supports "Public client" / "PKCE only" at registration time. If not, we'd need a tiny backend just to hold the client secret — adds infra scope.
2. **`launchWebAuthFlow` redirect URI** — `chromiumapp.org` redirect URIs are auto-whitelisted by Chrome but Atlassian needs to accept them as callback URLs. Test early.
3. **Rate limits** — OAuth adds a refresh call roughly every hour. Unlikely to be a problem but worth noting.
4. **Side panel OAuth flow** — `chrome.identity.launchWebAuthFlow` opens a popup window. Double-check UX in side-panel context (may need to trigger from options page to avoid side-panel close on popup).
5. **Existing JIRA comment mode + OAuth** — ensure the comment flow we just shipped works without regression after the migration. Comment mode's mention picker specifically hits `/rest/api/3/user/assignable/search` — needs the user-read scope.

---

## 9. Out of scope (separately tracked)

- JSM (Jira Service Management) customer portal integration for external-user tickets
- B2B invite-link flow (admin-provisioned per-client onboarding URL)
- Service-account + backend-proxy architecture for orgs that refuse per-user OAuth
- Atlassian Connect / Forge app alternative

These are decisions for after OAuth is in production.

---

## 10. Resume pointer

Everything before this plan is committed on `feature/jira-integration` at `4e74240`. The Jira comment mode (title hide, mention input, ticket picker, attachment-required, environment opt-in) is shipped and working.

To pick up: branch off `feature/jira-integration` → `feature/jira-oauth` and start at §4 (OAuth app registration).
