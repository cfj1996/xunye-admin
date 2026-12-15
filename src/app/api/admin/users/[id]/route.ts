import { NextResponse } from 'next/server';
import { LedgerType } from '@prisma/client';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin-auth';
import { hashPassword } from '@/lib/password';
import { prisma } from '@/lib/prisma';

const patchUserSchema = z.object({
  nickname: z.string().min(1).max(60).optional(),
  status: z.enum(['ACTIVE', 'BANNED']).optional(),
  role: z.enum(['USER', 'ADMIN']).optional(),
  password: z.string().min(6).max(120).optional(),
  creditDelta: z.number().int().optional(),
  remark: z.string().max(200).optional(),
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const parsed = patchUserSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: '参数格式不正确' }, { status: 400 });
  }

  const { creditDelta, remark, password, ...profilePatch } = parsed.data;

  try {
    const user = await prisma.$transaction(async tx => {
      const current = await tx.user.findUnique({ where: { id } });
      if (!current) throw new Error('NOT_FOUND');

      const nextCredits = creditDelta ? Math.max(0, current.credits + creditDelta) : current.credits;
      const updated = await tx.user.update({
        where: { id },
        data: {
          ...profilePatch,
          ...(password ? { passwordHash: hashPassword(password) } : {}),
          ...(creditDelta ? { credits: nextCredits } : {}),
        },
        select: {
          id: true,
          email: true,
          username: true,
          nickname: true,
          role: true,
          status: true,
          credits: true,
          apiToken: true,
        },
      });

      if (creditDelta && creditDelta !== 0) {
        await tx.creditLedger.create({
          data: {
            userId: id,
            type: LedgerType.ADMIN_ADJUST,
            amount: nextCredits - current.credits,
            balanceAfter: nextCredits,
            remark: remark?.trim() || (creditDelta > 0 ? '管理员手动赠送积分' : '管理员手动扣除积分'),
          },
        });
      }

      return updated;
    });

    return NextResponse.json({ user });
  } catch (err) {
    if (err instanceof Error && err.message === 'NOT_FOUND') {
      return NextResponse.json({ error: '用户不存在' }, { status: 404 });
    }
    throw err;
  }
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (auth.admin?.id === id) {
    return NextResponse.json({ error: '不能删除当前登录的管理员账号' }, { status: 400 });
  }

  await prisma.user.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
