import { NextResponse } from 'next/server';
import { LedgerType, OrderStatus, PaymentMethod } from '@prisma/client';
import { z } from 'zod';
import { authenticateExtUser } from '@/lib/ext-auth';
import { generateOrderNo } from '@/lib/format';
import { prisma } from '@/lib/prisma';
import { getAppSettings } from '@/lib/settings';

const createOrderSchema = z.object({
  packageId: z.string().min(1),
  paymentMethod: z.enum(['WECHAT', 'ALIPAY', 'STRIPE']).default('WECHAT'),
  instantConfirm: z.boolean().optional(),
});

export async function GET(req: Request) {
  const auth = await authenticateExtUser(req);
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const orders = await prisma.order.findMany({
    where: { userId: auth.user.id },
    orderBy: { createdAt: 'desc' },
    take: 30,
    include: { package: { select: { name: true } } },
  });

  return NextResponse.json({
    orders: orders.map(o => ({
      id: o.id,
      orderNo: o.orderNo,
      packageId: o.packageId,
      packageName: o.package.name,
      credits: o.credits,
      amountCents: o.amountCents,
      paymentMethod: o.paymentMethod,
      status: o.status,
      paidAt: o.paidAt,
      createdAt: o.createdAt,
    })),
  });
}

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

  const settings = await getAppSettings();
  const shouldInstantConfirm = settings.allowInstantPayment && parsed.data.instantConfirm !== false;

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
        status: shouldInstantConfirm ? OrderStatus.PAID : OrderStatus.PENDING,
        paidAt: shouldInstantConfirm ? new Date() : null,
      },
    });

    let credits = auth.user.credits;
    if (shouldInstantConfirm) {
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

    return {
      order: {
        id: order.id,
        orderNo: order.orderNo,
        packageId: order.packageId,
        packageName: pkg.name,
        credits: order.credits,
        amountCents: order.amountCents,
        paymentMethod: order.paymentMethod,
        status: order.status,
        paidAt: order.paidAt,
        createdAt: order.createdAt,
      },
      credits,
      instantConfirmed: shouldInstantConfirm,
    };
  });

  return NextResponse.json(result, { status: 201 });
}
