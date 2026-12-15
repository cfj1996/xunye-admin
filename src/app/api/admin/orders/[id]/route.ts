import { NextResponse } from 'next/server';
import { LedgerType, OrderStatus } from '@prisma/client';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin-auth';
import { prisma } from '@/lib/prisma';

const patchOrderSchema = z.object({
  status: z.enum(['PAID', 'CANCELLED', 'REFUNDED']),
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const parsed = patchOrderSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: '状态参数不正确' }, { status: 400 });
  }

  try {
    const order = await prisma.$transaction(async tx => {
      const current = await tx.order.findUnique({ where: { id }, include: { package: true } });
      if (!current) throw new Error('NOT_FOUND');

      if (parsed.data.status === 'PAID' && current.status === OrderStatus.PENDING) {
        const user = await tx.user.update({
          where: { id: current.userId },
          data: { credits: { increment: current.credits } },
        });
        await tx.creditLedger.create({
          data: {
            userId: current.userId,
            type: LedgerType.PURCHASE,
            amount: current.credits,
            balanceAfter: user.credits,
            refId: current.orderNo,
            remark: `购买套餐「${current.package.name}」到账`,
          },
        });
        return tx.order.update({
          where: { id },
          data: { status: OrderStatus.PAID, paidAt: new Date() },
        });
      }

      if (parsed.data.status === 'REFUNDED' && current.status === OrderStatus.PAID) {
        const user = await tx.user.findUnique({ where: { id: current.userId } });
        if (user) {
          const nextCredits = Math.max(0, user.credits - current.credits);
          await tx.user.update({ where: { id: current.userId }, data: { credits: nextCredits } });
          await tx.creditLedger.create({
            data: {
              userId: current.userId,
              type: LedgerType.REFUND,
              amount: nextCredits - user.credits,
              balanceAfter: nextCredits,
              refId: current.orderNo,
              remark: `订单 ${current.orderNo} 退款扣回积分`,
            },
          });
        }
        return tx.order.update({ where: { id }, data: { status: OrderStatus.REFUNDED } });
      }

      return tx.order.update({ where: { id }, data: { status: parsed.data.status } });
    });

    return NextResponse.json({ order });
  } catch (err) {
    if (err instanceof Error && err.message === 'NOT_FOUND') {
      return NextResponse.json({ error: '订单不存在' }, { status: 404 });
    }
    throw err;
  }
}
