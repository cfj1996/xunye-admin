import { NextResponse } from 'next/server';
import { LedgerType, UserRole, UserStatus } from '@prisma/client';
import { z } from 'zod';
import { generateApiToken, hashPassword } from '@/lib/password';
import { prisma } from '@/lib/prisma';
import { getAppSettings } from '@/lib/settings';

const registerSchema = z.object({
  email: z.string().email('请输入有效的邮箱地址'),
  password: z.string().min(6, '密码长度至少为 6 位').max(120),
  nickname: z.string().trim().min(1).max(60).optional(),
});

export async function POST(req: Request) {
  const parsed = registerSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message || '注册信息格式不正确';
    return NextResponse.json({ error: firstIssue }, { status: 400 });
  }

  const email = parsed.data.email.trim().toLowerCase();
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) {
    return NextResponse.json({ error: '该邮箱已注册，请直接登录' }, { status: 409 });
  }

  const settings = await getAppSettings();
  const bonus = settings.registerBonusCredits;
  const nickname = parsed.data.nickname?.trim() || email.split('@')[0] || '循页用户';
  const apiToken = generateApiToken();

  const user = await prisma.$transaction(async tx => {
    const created = await tx.user.create({
      data: {
        email,
        nickname,
        passwordHash: hashPassword(parsed.data.password),
        role: UserRole.USER,
        status: UserStatus.ACTIVE,
        credits: bonus,
        apiToken,
      },
    });

    if (bonus > 0) {
      await tx.creditLedger.create({
        data: {
          userId: created.id,
          type: LedgerType.ADMIN_ADJUST,
          amount: bonus,
          balanceAfter: bonus,
          remark: `新用户注册赠送 +${bonus} 积分`,
        },
      });
    }

    return created;
  });

  return NextResponse.json(
    {
      token: user.apiToken,
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        nickname: user.nickname,
        avatarUrl: user.avatarUrl,
        role: user.role,
        credits: user.credits,
        checkedInToday: false,
      },
    },
    { status: 201 },
  );
}
