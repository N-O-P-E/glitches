// backend/supabase/functions/_shared/license-key.ts
// Crockford base32 alphabet without visually ambiguous chars (I, L, O, U).
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function generateLicenseKey(): string {
  const bytes = new Uint8Array(10); // 10 bytes → 16 base32 chars (5 bits per char)
  crypto.getRandomValues(bytes);

  let buf = '';
  let bits = 0;
  let acc = 0;
  for (const b of bytes) {
    acc = (acc << 8) | b;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      buf += ALPHABET[(acc >> bits) & 0x1f];
    }
  }
  if (bits > 0) buf += ALPHABET[(acc << (5 - bits)) & 0x1f];

  const chunks = [buf.slice(0, 4), buf.slice(4, 8), buf.slice(8, 12), buf.slice(12, 16)];
  return `GL-${chunks.join('-')}`;
}

export function normalizeLicenseKey(input: string): string {
  return input.trim().toUpperCase();
}
