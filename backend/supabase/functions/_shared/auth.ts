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
