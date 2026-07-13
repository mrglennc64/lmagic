import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import {
  COOKIE_NAME,
  SESSION_TTL_MS,
  createSessionValue,
  verifySessionValue,
  type Role,
} from './session';

export async function getRole(): Promise<Role | null> {
  const value = cookies().get(COOKIE_NAME)?.value;
  return verifySessionValue(value);
}

export async function requireRole(role: Role): Promise<void> {
  const current = await getRole();
  if (current !== role) redirect('/');
}

export function matchPasscode(passcode: string): Role | null {
  const client = process.env.CLIENT_PASSCODE;
  const admin = process.env.ADMIN_PASSCODE;
  const input = passcode.trim();
  if (admin && safeEqual(input, admin)) return 'admin';
  if (client && safeEqual(input, client)) return 'client';
  return null;
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function startSession(role: Role): Promise<void> {
  const value = await createSessionValue(role);
  cookies().set(COOKIE_NAME, value, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: SESSION_TTL_MS / 1000,
    path: '/',
  });
}

export function endSession(): void {
  cookies().delete(COOKIE_NAME);
}
