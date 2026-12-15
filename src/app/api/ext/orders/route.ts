import { NextResponse } from 'next/server';
import { LedgerType, OrderStatus, PaymentMethod } from '@prisma/client';
import { z } from 'zod';
import { authenticateExtUser } from '@/lib/ext-auth';
import { generateOrderNo } from '@/lib/format';
import { prisma } from '@/lib/prisma';

const createOrderSchema = z.object({
  packageId: z.string().min(1),
  paymentMethod: z.enum(['WECHAT', 'ALIPAY', 'STRIPE']).default('WECHAT'),
  instantConfirm: z.boolean().default(false),
});

export async function POST(req: Request) {
  const auth = await authenticateExtUser(req);
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const parsed = createOrderSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: '下单参数不正确' }, { status: 400 });
  }

  const pkg = await prisma.creditPackage.findFirst({ where: { id: parsed.data.packageId, enabled: true } });
  if (!pkg) {
    return NextResponse.json({ error: '套餐不存在或已下架' }, { status: 404 });
  }

  const totalCredits = pkg.credits + pkg.bonusCredits;
  const orderNo = generateOrderNo();

  const result = await prisma.$transaction(async tx => {
    const order = await tx.order.create({
      data: {
        orderNo,
        userId: auth.user.id,
        packageId: pkg.id,
        credits: totalCredits,
        amountCents: pkg.priceCents,
        paymentMethod: parsed.data.paymentMethod as PaymentMethod,
        status: parsed.data.instantConfirm ? OrderStatus.PAID : OrderStatus.PENDING,
        paidAt: parsed.data.instantConfirm ? new Date() : null,
      },
    });

    let credits = auth.user.credits;
    if (parsed.data.instantConfirm) {
      const updated = await tx.user.update({
        where: { id: auth.user.id },
        data: { credits: { increment: totalCredits } },
      });
      credits = updated.credits;
      await tx.creditLedger.create({
        data: {
          userId: auth.user.id,
          type: LedgerType.PURCHASE,
          amount: totalCredits,
          balanceAfter: credits,
          refId: orderNo,
          remark: `购买「${pkg.name}」到账 +${totalCredits} 积分`,
        },
      });
    }

    return { order, credits };
  });

  return NextResponse.json(result, { status: 201 });
}
