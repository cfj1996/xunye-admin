import { NextResponse } from 'next/server';
import { authenticateExtUser } from '@/lib/ext-auth';
import { prisma } from '@/lib/prisma';

export async function GET(req: Request, context: { params: Promise<{ orderNo: string }> }) {
  const auth = await authenticateExtUser(req);
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { orderNo } = await context.params;
  const order = await prisma.order.findFirst({
    where: { orderNo, userId: auth.user.id },
    include: { package: { select: { name: true } } },
  });

  if (!order) {
    return NextResponse.json({ error: '订单不存在' }, { status: 404 });
  }

  return NextResponse.json({
    order: {
      id: order.id,
      orderNo: order.orderNo,
      packageId: order.packageId,
      packageName: order.package.name,
      credits: order.credits,
      amountCents: order.amountCents,
      paymentMethod: order.paymentMethod,
      status: order.status,
      checkoutUrl: order.checkoutUrl,
      paidAt: order.paidAt,
      createdAt: order.createdAt,
    },
    credits: auth.user.credits,
  });
}
