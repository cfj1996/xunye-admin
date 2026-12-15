import { NextResponse } from 'next/server';
import { UserStatus } from '@prisma/client';
import { z } from 'zod';
import { isSameUtcDay } from '@/lib/format';
import { verifyPassword } from '@/lib/password';
import { prisma } from '@/lib/prisma';

const loginSchema = z.object({
  account: z.string().min(1).max(120),
  password: z.string().min(1).max(120),
});

export async function POST(req: Request) {
  const parsed = loginSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: '请输入账号和密码' }, { status: 400 });
  }

  const raw = parsed.data.account.trim();
  const user = await prisma.user.findFirst({
    where: {
      OR: [{ email: raw.toLowerCase() }, { username: raw }],
    },
  });

  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    return NextResponse.json({ error: '账号或密码错误' }, { status: 401 });
  }

  if (user.status !== UserStatus.ACTIVE) {
    return NextResponse.json({ error: '该账号已被禁用，请联系管理员' }, { status: 403 });
  }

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
