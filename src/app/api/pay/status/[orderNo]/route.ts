import { NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { OrderStatus, PaymentMethod } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';

export async function GET(_req: Request, context: { params: Promise<{ orderNo: string }> }) {
  const { orderNo } = await context.params;
  const order = await prisma.order.findUnique({
    where: { orderNo },
    include: { package: { select: { name: true } } },
  });

  if (!order) {
    return NextResponse.json({ error: '订单不存在' }, { status: 404 });
  }

  let qrDataUrl = '';
  if (
    order.status === OrderStatus.PENDING &&
    order.paymentMethod === PaymentMethod.WECHAT &&
    order.checkoutUrl.startsWith('weixin://')
  ) {
    qrDataUrl = await QRCode.toDataURL(order.checkoutUrl, { width: 260, margin: 2 });
  }

  return NextResponse.json({
    orderNo: order.orderNo,
    packageName: order.package.name,
    credits: order.credits,
    amountCents: order.amountCents,
    status: order.status,
    paymentMethod: order.paymentMethod,
    qrDataUrl,
  });
}
