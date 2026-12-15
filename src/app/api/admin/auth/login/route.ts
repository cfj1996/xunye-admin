import { NextResponse } from 'next/server';
import { UserRole, UserStatus } from '@prisma/client';
import { z } from 'zod';
import { attachAdminCookie, createAdminSessionToken } from '@/lib/admin-auth';
import { verifyPassword } from '@/lib/password';
import { prisma } from '@/lib/prisma';

const loginSchema = z.object({
  account: z.string().min(1).max(120),
  password: z.string().min(1).max(120),
});

export async function POST(req: Request) {
  const parsed = loginSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: '请输入管理员账号和密码' }, { status: 400 });
  }

  const account = parsed.data.account.trim();
  const user = await prisma.user.findFirst({
    where: {
      OR: [{ username: account }, { email: account.toLowerCase() }],
    },
  });

  if (!user || user.role !== UserRole.ADMIN || !verifyPassword(parsed.data.password, user.passwordHash)) {
    return NextResponse.json({ error: '账号或密码错误' }, { status: 401 });
  }

  if (user.status !== UserStatus.ACTIVE) {
    return NextResponse.json({ error: '该管理员账号已被禁用' }, { status: 403 });
  }

  const token = createAdminSessionToken(user.id, user.username || user.email);
  const res = NextResponse.json({
    admin: {
      id: user.id,
      username: user.username,
      email: user.email,
      nickname: user.nickname,
      role: user.role,
    },
  });
  attachAdminCookie(res, token);
  return res;
}
