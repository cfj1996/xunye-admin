import { NextResponse } from 'next/server';
import { LedgerType, UserRole, UserStatus } from '@prisma/client';
import { z } from 'zod';
import { isSameUtcDay } from '@/lib/format';
import { generateApiToken } from '@/lib/password';
import { prisma } from '@/lib/prisma';
import { getAppSettings } from '@/lib/settings';

const googleSchema = z
  .object({
    idToken: z.string().min(10).optional(),
    accessToken: z.string().min(10).optional(),
  })
  .refine(v => Boolean(v.idToken || v.accessToken), { message: '缺少 Google 登录凭证' });

interface GoogleProfile {
  sub: string;
  email: string;
  name?: string;
  picture?: string;
  aud?: string;
}

async function verifyGoogleCredential(input: { idToken?: string; accessToken?: string }, expectedClientId: string): Promise<GoogleProfile> {
  if (input.idToken) {
    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(input.idToken)}`,
      { cache: 'no-store' },
    );
    if (!res.ok) throw new Error('Google ID Token 校验失败');
    const data = (await res.json()) as {
      sub?: string;
      email?: string;
      email_verified?: string | boolean;
      name?: string;
      picture?: string;
      aud?: string;
    };
    if (!data.sub || !data.email) throw new Error('未能获取 Google 账号邮箱');
    if (expectedClientId && data.aud && data.aud !== expectedClientId) {
      throw new Error('Google Client ID 不匹配');
    }
    return {
      sub: data.sub,
      email: data.email.toLowerCase(),
      name: data.name,
      picture: data.picture,
      aud: data.aud,
    };
  }

  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${input.accessToken}` },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error('Google Access Token 校验失败');
  const data = (await res.json()) as {
    sub?: string;
    email?: string;
    name?: string;
    picture?: string;
  };
  if (!data.sub || !data.email) throw new Error('未能获取 Google 账号信息');

  if (expectedClientId) {
    const infoRes = await fetch(
      `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(input.accessToken!)}`,
      { cache: 'no-store' },
    );
    if (infoRes.ok) {
      const info = (await infoRes.json()) as { aud?: string; azp?: string };
      const tokenAud = info.aud || info.azp;
      if (tokenAud && tokenAud !== expectedClientId) {
        throw new Error('Google OAuth 应用不匹配');
      }
    }
  }

  return {
    sub: data.sub,
    email: data.email.toLowerCase(),
    name: data.name,
    picture: data.picture,
  };
}

export async function POST(req: Request) {
  const parsed = googleSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Google 登录参数不正确' }, { status: 400 });
  }

  const settings = await getAppSettings();
  let profile: GoogleProfile;
  try {
    profile = await verifyGoogleCredential(parsed.data, settings.googleClientId);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Google 登录校验失败，请重试' },
      { status: 401 },
    );
  }

  const existing = await prisma.user.findFirst({
    where: {
      OR: [{ googleId: profile.sub }, { email: profile.email }],
    },
  });

  if (existing && existing.status !== UserStatus.ACTIVE) {
    return NextResponse.json({ error: '该账号已被禁用，请联系管理员' }, { status: 403 });
  }

  const user = existing
    ? await prisma.user.update({
        where: { id: existing.id },
        data: {
          googleId: profile.sub,
          ...(profile.picture ? { avatarUrl: profile.picture } : {}),
        },
      })
    : await prisma.$transaction(async tx => {
        const bonus = settings.registerBonusCredits;
        const created = await tx.user.create({
          data: {
            email: profile.email,
            googleId: profile.sub,
            nickname: profile.name?.trim() || profile.email.split('@')[0] || 'Google 用户',
            avatarUrl: profile.picture || null,
            role: UserRole.USER,
            status: UserStatus.ACTIVE,
            credits: bonus,
            apiToken: generateApiToken(),
          },
        });
        if (bonus > 0) {
          await tx.creditLedger.create({
            data: {
              userId: created.id,
              type: LedgerType.ADMIN_ADJUST,
              amount: bonus,
              balanceAfter: bonus,
              remark: `Google 注册赠送 +${bonus} 积分`,
            },
          });
        }
        return created;
      });

  const checkedInToday = user.lastCheckInAt ? isSameUtcDay(user.lastCheckInAt, new Date()) : false;

  return NextResponse.json({
    token: user.apiToken,
    user: {
      id: user.id,
      email: user.email,
      username: user.username,
      nickname: user.nickname,
      avatarUrl: user.avatarUrl,
      role: user.role,
      credits: user.credits,
      checkedInToday,
    },
  });
}
