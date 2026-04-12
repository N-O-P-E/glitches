// jwt.test.ts
import { assertEquals, assertRejects } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { signEntitlement, verifyEntitlement } from './jwt.ts';

const SECRET = 'test-secret-long-enough-for-hs256-signing-abcdefgh';

Deno.test('signEntitlement → verifyEntitlement round-trips the claims', async () => {
  const jwt = await signEntitlement(
    { email: 'a@b.com', status: 'active', plan: 'personal', deviceId: 'dev-1' },
    SECRET,
    60,
  );
  const claims = await verifyEntitlement(jwt, SECRET);
  assertEquals(claims.email, 'a@b.com');
  assertEquals(claims.status, 'active');
  assertEquals(claims.plan, 'personal');
  assertEquals(claims.deviceId, 'dev-1');
});

Deno.test('verifyEntitlement rejects tampered token', async () => {
  const jwt = await signEntitlement(
    { email: 'a@b.com', status: 'active', plan: 'personal', deviceId: 'd' },
    SECRET,
    60,
  );
  const tampered = jwt.slice(0, -4) + 'AAAA';
  await assertRejects(() => verifyEntitlement(tampered, SECRET));
});
