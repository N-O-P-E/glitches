// backendClient.ts
const BASE = 'https://hbieoplhrwygajqripla.supabase.co/functions/v1';

export type Entitlement = {
  email: string;
  status: 'active' | 'trialing' | 'expired' | 'none';
  plan: 'personal' | 'key' | null;
  deviceId: string;
};

export const fetchEntitlement = async (params: {
  googleAccessToken: string;
  deviceId: string;
}): Promise<{ token: string; claims: Entitlement; expiresIn: number }> => {
  const res = await fetch(`${BASE}/entitlement`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw Object.assign(new Error(body.error ?? 'entitlement_failed'), { code: body.error, body });
  }
  return res.json();
};

export const redeemKey = async (params: {
  googleAccessToken: string;
  key: string;
}): Promise<{ ok: true; type: string }> => {
  const res = await fetch(`${BASE}/redeem-key`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(params),
  });
  const body = await res.json();
  if (!res.ok) {
    throw Object.assign(new Error(body.error ?? 'redeem_failed'), { code: body.error });
  }
  return body;
};

export const listDevices = async (params: {
  googleAccessToken: string;
}): Promise<{ devices: Array<{ id: string; label: string | null; last_seen_at: string }> }> => {
  const res = await fetch(`${BASE}/list-devices`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) throw new Error('list_devices_failed');
  return res.json();
};

export const removeDevice = async (params: { googleAccessToken: string; deviceId: string }): Promise<void> => {
  const res = await fetch(`${BASE}/remove-device`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) throw new Error('remove_device_failed');
};
