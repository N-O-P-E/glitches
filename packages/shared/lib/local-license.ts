// Built-in license key. Anyone who enters this key (with any email)
// activates entirely on the device, without calling the paywall backend.
// Like the rest of the client-side gate this is a UX gate, not a security
// boundary.

const LOCAL_LICENSE_KEY = 'NOPE-LOCAL-LOCAL-LOCAL';
const TEN_YEARS_SECONDS = 10 * 365 * 24 * 60 * 60;

// Mirrors the `activate` Edge Function response so callers can use the
// result in place of the fetched JSON. Returns null for any other key.
const localActivation = (email: string, key: string, deviceId: string) => {
  if (key.trim().toUpperCase() !== LOCAL_LICENSE_KEY) return null;
  return {
    token: 'local',
    expiresIn: TEN_YEARS_SECONDS,
    claims: {
      email: email.trim().toLowerCase(),
      status: 'active' as const,
      plan: 'key' as const,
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
    },
  };
};

export { localActivation };
