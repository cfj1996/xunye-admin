import { NextResponse } from 'next/server';
import { authenticateExtUser } from '@/lib/ext-auth';
import { isSameUtcDay } from '@/lib/format';
import { prisma } from '@/lib/prisma';
import { getAppSettings, getEnabledPaymentMethods } from '@/lib/settings';

export async function GET(req: Request) {
  const auth = await authenticateExtUser(req);
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const [rules, ledgers, orders, settings] = await Promise.all([
    prisma.creditRule.findMany({ where: { enabled: true }, orderBy: { action: 'asc' } }),
    prisma.creditLedger.findMany({
      where: { userId: auth.user.id },
      orderBy: { createdAt: 'desc' },
      take: 30,
    }),
    prisma.order.findMany({
      where: { userId: auth.user.id },
      orderBy: { createdAt: 'desc' },
      take: 20,
      include: { package: { select: { name: true } } },
    }),
    getAppSettings(),
  ]);

  const checkedInToday = auth.user.lastCheckInAt ? isSameUtcDay(auth.user.lastCheckInAt, new Date()) : false;

  return NextResponse.json({
    user: {
      id: auth.user.id,
      email: auth.user.email,
      username: auth.user.username,
      nickname: auth.user.nickname,
      avatarUrl: auth.user.avatarUrl,
      role: auth.user.role,
      credits: auth.user.credits,
      checkedInToday,
      lastCheckInAt: auth.user.lastCheckInAt,
    },
    rules,
    ledgers,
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
    allowInstantPayment: settings.allowInstantPayment,
    enabledPaymentMethods: getEnabledPaymentMethods(settings),
  });
}
