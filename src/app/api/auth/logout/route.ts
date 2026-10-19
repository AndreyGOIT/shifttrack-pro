import { NextRequest, NextResponse } from 'next/server';
import {
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
} from '../../../../lib/auth';
import { AuthSessionService } from '../../../../infrastructure/auth/AuthSessionService';

export async function POST(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (token) await new AuthSessionService().revoke(token);

  const response = NextResponse.json({ authenticated: false });
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    ...sessionCookieOptions(new Date(0)),
    maxAge: 0,
  });

  return response;
}
