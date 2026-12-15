import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { UserRole, UserStatus } from '@prisma/client';
import { prisma } from './prisma';

export const ADMIN_COOKIE_NAME = 'xunye_admin_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface AdminSessionPayload {
  userId: string;
  username: string;
  exp: number;
}

function getSecret(): string {
  return process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_API_KEY || 'xunye-admin-dev-secret';
}

function sign(data: string): string {
  return createHmac('sha256', getSecret()).update(data).digest('base64url');
}

export function createAdminSessionToken(userId: string, username: string): string {
  const payload: AdminSessionPayload = {
    userId,
    username,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = sign(encoded);
  return `${encoded}.${sig}`;
}

export function verifyAdminSessionToken(token: string | undefined | null): AdminSessionPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expected = sign(encoded);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AdminSessionPayload;
    if (!payload.userId || typeof payload.exp !== 'number' || payload.exp < Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function attachAdminCookie(res: NextResponse, token: string): void {
  res.cookies.set(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export function clearAdminCookie(res: NextResponse): void {
  res.cookies.set(ADMIN_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
}

export async function getCurrentAdmin() {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  const payload = verifyAdminSessionToken(token);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: {
      id: true,
      email: true,
      username: true,
      nickname: true,
      role: true,
      status: true,
    },
  });

  if (!user || user.role !== UserRole.ADMIN || user.status !== UserStatus.ACTIVE) {
    return null;
  }
  return user;
}

export async function requireAdmin(req?: Request) {
  const apiKey = req?.headers.get('x-admin-api-key')?.trim();
  const configuredKey = process.env.ADMIN_API_KEY?.trim();
  if (apiKey && configuredKey && apiKey === configuredKey) {
    return { ok: true as const, admin: null };
  }

  const admin = await getCurrentAdmin();
  if (!admin) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: '请先登录管理后台' }, { status: 401 }),
    };
  }

  return { ok: true as const, admin };
}
