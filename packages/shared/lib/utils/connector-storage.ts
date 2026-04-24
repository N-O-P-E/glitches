// Per-account connector storage.
//
// Connector credentials (GitHub PAT, Jira domain/email/token, Productive
// org + API token, Auto-fix Anthropic key) are device-local — they never
// leave chrome.storage.local. Historically they were also GLOBAL on the
// device: if account A signed in, connected GitHub, then signed out,
// account B signing in on the same Chrome profile inherited A's GitHub
// tokens. That's a privacy leak.
//
// This module namespaces each connector blob under `acct:<email>:<key>`
// keys so every account has its own private copy. The existing code keeps
// reading/writing the "working" top-level keys (`githubToken`, `jiraDomain`,
// etc.) — we just snapshot them into the account slot on sign-out and
// restore from that slot on sign-in. No other code needs to change.
//
// This is purely client-side. Nothing is sent to any server.

// All keys that make up a connector credential set. Any new connector must
// be added here so it participates in per-account isolation. `githubPat`
// and `githubPatUser` are the legacy pair the background service worker
// still reads; keeping both halves of the GitHub dual-key set means we
// don't care which site reads which key.
const CONNECTOR_KEYS = [
  'githubToken',
  'githubPat',
  'githubPatUser',
  'jiraDomain',
  'jiraEmail',
  'jiraToken',
  'jiraUser',
  'productiveApiToken',
  'productiveOrgId',
  'productiveUser',
  'autoFixSettings',
] as const;

type ConnectorKey = (typeof CONNECTOR_KEYS)[number];
type ConnectorBlob = Partial<Record<ConnectorKey, unknown>>;

const slotKey = (email: string) => `acct:${email.trim().toLowerCase()}:connectors`;

/**
 * Copy the current top-level connector keys into the account's slot.
 * Call this during sign-out, before `clearWorkingConnectors()`, so the
 * account can reload its credentials on next sign-in.
 */
const snapshotConnectorsForAccount = async (email: string | undefined): Promise<void> => {
  if (!email) return;
  const working = (await chrome.storage.local.get([...CONNECTOR_KEYS])) as ConnectorBlob;
  // Only persist keys that actually have a value — no point storing a
  // slot full of `undefined`.
  const blob: ConnectorBlob = {};
  for (const k of CONNECTOR_KEYS) {
    if (working[k] !== undefined) blob[k] = working[k];
  }
  await chrome.storage.local.set({ [slotKey(email)]: blob });
};

/**
 * Load the account's saved connector blob into the top-level keys that
 * the rest of the extension reads. If the account has no saved blob
 * (first sign-in on this device), the top-level keys are cleared so the
 * previous user's credentials don't leak in.
 *
 * Migration behaviour: if no account has ever been snapshotted on this
 * device (no `acct:*:connectors` keys exist) but working keys already
 * hold tokens, those tokens belonged to the currently-activating email
 * — they were written before this module existed. Adopt them as the
 * account's initial snapshot instead of wiping.
 */
const restoreConnectorsForAccount = async (email: string | undefined): Promise<void> => {
  if (!email) {
    await clearWorkingConnectors();
    return;
  }

  const stored = (await chrome.storage.local.get(slotKey(email))) as Record<string, ConnectorBlob | undefined>;
  const blob = stored[slotKey(email)] ?? {};

  if (Object.keys(blob).length > 0) {
    // Account has a saved snapshot — replace the working keys with it.
    await clearWorkingConnectors();
    await chrome.storage.local.set(blob);
    return;
  }

  // No snapshot for this email. Before clearing, check whether this is a
  // first-run migration from the old global-tokens model: working keys
  // exist AND no account has ever been snapshotted. In that case the
  // tokens belong to whoever is signing in now.
  const allStorage = await chrome.storage.local.get(null);
  const hasAnyAcctSnapshots = Object.keys(allStorage).some(k => k.startsWith('acct:') && k.endsWith(':connectors'));
  if (!hasAnyAcctSnapshots) {
    const workingHasValues = CONNECTOR_KEYS.some(k => allStorage[k] !== undefined);
    if (workingHasValues) {
      // Adopt the current working keys as this account's snapshot. Do
      // NOT clear working keys — the rest of the extension should keep
      // reading the same values it had a moment ago.
      await snapshotConnectorsForAccount(email);
      return;
    }
  }

  // Normal different-account sign-in (or clean slate): wipe so the new
  // account doesn't inherit the previous user's connections.
  await clearWorkingConnectors();
};

/**
 * Remove the top-level working connector keys. Used on sign-out (after
 * snapshotting) so the signed-out state has no credentials visible.
 */
const clearWorkingConnectors = async (): Promise<void> => {
  await chrome.storage.local.remove([...CONNECTOR_KEYS]);
};

export { CONNECTOR_KEYS, snapshotConnectorsForAccount, restoreConnectorsForAccount, clearWorkingConnectors };
