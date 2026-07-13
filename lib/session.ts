// Edge-safe session token helpers (Web Crypto only — used by middleware and server).

export const COOKIE_NAME = 'nss_session';
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

export type Role = 'client' | 'admin';

function getSecret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error('SESSION_SECRET is not set');
  return s;
}

async function hmacHex(data: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(getSecret()),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(data));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function createSessionValue(role: Role): Promise<string> {
  const expires = Date.now() + SESSION_TTL_MS;
  const payload = `${role}.${expires}`;
  const sig = await hmacHex(payload);
  return `${payload}.${sig}`;
}

export async function verifySessionValue(value: string | undefined): Promise<Role | null> {
  if (!value) return null;
  const parts = value.split('.');
  if (parts.length !== 3) return null;
  const [role, expires, sig] = parts;
  if (role !== 'client' && role !== 'admin') return null;
  const exp = Number(expires);
  if (!Number.isFinite(exp) || exp < Date.now()) return null;
  const expected = await hmacHex(`${role}.${expires}`);
  if (sig.length !== expected.length) return null;
  // constant-time compare
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= sig.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0 ? (role as Role) : null;
}
