// backend/scripts/mint-keys.ts
// Usage: deno run --allow-net --allow-env mint-keys.ts --count 10 --note "Launch week giveaway"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

const SAFE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function block(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  return [...bytes].map(b => SAFE_ALPHABET[b % SAFE_ALPHABET.length]).join('');
}
function newKey(): string {
  return `NOPE-${block()}-${block()}-${block()}`;
}

const args = Object.fromEntries(
  Deno.args.reduce<[string, string][]>(
    (acc, cur, i, arr) => (cur.startsWith('--') ? [...acc, [cur.slice(2), arr[i + 1]]] : acc),
    [],
  ),
);
const count = parseInt(args.count ?? '1', 10);
const note = args.note ?? null;

const supa = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const keys: string[] = [];
for (let i = 0; i < count; i++) keys.push(newKey());
const { error } = await supa.from('license_keys').insert(keys.map(k => ({ key: k, note })));
if (error) {
  console.error(error);
  Deno.exit(1);
}
console.log(keys.join('\n'));
