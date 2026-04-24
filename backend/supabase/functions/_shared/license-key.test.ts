// backend/supabase/functions/_shared/license-key.test.ts
import { assertEquals, assertMatch, assertNotEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { generateLicenseKey, normalizeLicenseKey } from './license-key.ts';

Deno.test('generateLicenseKey returns GL- prefix + 5-5-5-5-6 Crockford-base32 chars', () => {
  const k = generateLicenseKey();
  assertMatch(k, /^GL-[A-Z0-9]{5}-[A-Z0-9]{5}-[A-Z0-9]{5}-[A-Z0-9]{5}-[A-Z0-9]{6}$/);
  assertMatch(k.slice(3), /^[^ILOU]+$/);
});

Deno.test('generateLicenseKey produces unique values', () => {
  const a = generateLicenseKey();
  const b = generateLicenseKey();
  assertNotEquals(a, b);
});

Deno.test('normalizeLicenseKey uppercases and trims whitespace', () => {
  assertEquals(normalizeLicenseKey('  gl-xkp3t-9w7rn-4zbm2-cy8qx-wvh3pk  '), 'GL-XKP3T-9W7RN-4ZBM2-CY8QX-WVH3PK');
});

Deno.test('normalizeLicenseKey passes through already-normalized keys', () => {
  assertEquals(normalizeLicenseKey('GL-XKP3T-9W7RN-4ZBM2-CY8QX-WVH3PK'), 'GL-XKP3T-9W7RN-4ZBM2-CY8QX-WVH3PK');
});

Deno.test('normalizeLicenseKey preserves legacy 4-group keys (backward compat)', () => {
  // Pre-128-bit keys stay valid; activate does exact-match lookup.
  assertEquals(normalizeLicenseKey('gl-xkp3-9w7r-n4zb-m2cy'), 'GL-XKP3-9W7R-N4ZB-M2CY');
});
