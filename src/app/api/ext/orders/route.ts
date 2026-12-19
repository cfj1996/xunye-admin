import { NextResponse } from 'next/server';
import { LedgerType, OrderStatus, PaymentMethod } from '@prisma/client';
import { z } from 'zod';
import { authenticateExtUser } from '@/lib/ext-auth';
import { generateOrderNo } from '@/lib/format';
import {
  buildAlipayPagePayUrl,
  createCreemCheckout,
  createWechatNativeOrder,
  resolvePublicOrigin,
  type PaymentCheckoutResult,
} from '@/lib/payments';
import { prisma } from '@/lib/prisma';
import { getAppSettings, isAlipayReady, isCreemReady, isWechatReady } from '@/lib/settings';

const createOrderSchema = z.object({
  packageId: z.string().min(1),
  paymentMethod: z.enum(['WECHAT', 'ALIPAY', 'CREEM', 'STRIPE']).default('WECHAT'),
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
      checkoutUrl: o.checkoutUrl || undefined,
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
  const method = parsed.data.paymentMethod;
  const totalCredits = pkg.credits + pkg.bonusCredits;
  const orderNo = generateOrderNo();
  const origin = resolvePublicOrigin(settings, req);

  // Determine whether the selected real payment channel is configured & enabled
  const useRealAlipay = method === 'ALIPAY' && isAlipayReady(settings);
  const useRealWechat = method === 'WECHAT' && isWechatReady(settings);
  const useRealCreem = method === 'CREEM' && isCreemReady(settings);
  const useRealGateway = useRealAlipay || useRealWechat || useRealCreem;

  if (useRealGateway) {
    // 1. Create PENDING order first
    const order = await prisma.order.create({
      data: {
        orderNo,
        userId: auth.user.id,
        packageId: pkg.id,
        credits: totalCredits,
        amountCents: pkg.priceCents,
        paymentMethod: method as PaymentMethod,
        status: OrderStatus.PENDING,
      },
    });

    // 2. Ask the real gateway for checkout URL / QR payload
    let payment: PaymentCheckoutResult;
    try {
      const subject = `循页积分套餐 - ${pkg.name} (${totalCredits}积分)`;
      if (useRealAlipay) {
        payment = buildAlipayPagePayUrl({
          settings,
          orderNo,
          amountCents: pkg.priceCents,
          subject,
          origin,
        });
      } else if (useRealWechat) {
        payment = await createWechatNativeOrder({
          settings,
          orderNo,
          amountCents: pkg.priceCents,
          description: subject,
          origin,
        });
      } else {
        payment = await createCreemCheckout({
          settings,
          orderNo,
          userId: auth.user.id,
          userEmail: auth.user.email,
          packageId: pkg.id,
          creemProductId: pkg.creemProductId,
          origin,
        });
      }
    } catch (err) {
      await prisma.order.update({
        where: { id: order.id },
        data: { status: OrderStatus.CANCELLED },
      });
      return NextResponse.json(
        { error: err instanceof Error ? err.message : '发起支付失败，请检查支付渠道配置' },
        { status: 502 },
      );
    }

    // 3. Persist checkoutUrl (for WeChat store raw codeUrl so /pay/wechat/[orderNo] can render QR)
    await prisma.order.update({
      where: { id: order.id },
      data: { checkoutUrl: payment.codeUrl || payment.url },
    });

    return NextResponse.json(
      {
        order: {
          id: order.id,
          orderNo: order.orderNo,
          packageId: order.packageId,
          packageName: pkg.name,
          credits: order.credits,
          amountCents: order.amountCents,
          paymentMethod: order.paymentMethod,
          status: order.status,
          checkoutUrl: payment.url,
          paidAt: order.paidAt,
          createdAt: order.createdAt,
        },
        credits: auth.user.credits,
        instantConfirmed: false,
        payment,
      },
      { status: 201 },
    );
  }

  // Fallback when real gateway is not configured: instant demo confirm (if allowed) or manual pending
  const shouldInstantConfirm = settings.allowInstantPayment && parsed.data.instantConfirm !== false;

  const result = await prisma.$transaction(async tx => {
    const order = await tx.order.create({
      data: {
        orderNo,
        userId: auth.user.id,
        packageId: pkg.id,
        credits: totalCredits,
        amountCents: pkg.priceCents,
        paymentMethod: method as PaymentMethod,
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
