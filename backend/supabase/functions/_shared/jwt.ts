// jwt.ts
import { SignJWT, jwtVerify } from 'https://deno.land/x/jose@v5.9.6/index.ts';

export type EntitlementClaims = {
  email: string;
  status: 'active' | 'trialing' | 'expired' | 'none';
  plan: 'personal' | 'key' | null;
  deviceId: string;
};

export async function signEntitlement(
  claims: EntitlementClaims,
  secret: string,
  expirySeconds: number,
): Promise<string> {
  const key = new TextEncoder().encode(secret);
  return await new SignJWT(claims as unknown as Record<string, unknown>)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + expirySeconds)
    .sign(key);
}

export async function verifyEntitlement(token: string, secret: string): Promise<EntitlementClaims> {
  const key = new TextEncoder().encode(secret);
  const { payload } = await jwtVerify(token, key);
  return {
    email: String(payload.email),
    status: payload.status as EntitlementClaims['status'],
    plan: (payload.plan ?? null) as EntitlementClaims['plan'],
    deviceId: String(payload.deviceId),
  };
}
