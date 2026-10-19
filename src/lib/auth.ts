import { cookies } from 'next/headers';
import {
  AuthSessionService,
  AuthenticatedUser,
} from '../infrastructure/auth/AuthSessionService';

export const SESSION_COOKIE_NAME = 'shifttrack_session';

export async function getAuthenticatedUser(
  sessionToken?: string,
): Promise<AuthenticatedUser | null> {
  const token =
    sessionToken ?? (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  return new AuthSessionService().findUser(token);
}

export function sessionCookieOptions(expiresAt: Date) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    expires: expiresAt,
  };
}
