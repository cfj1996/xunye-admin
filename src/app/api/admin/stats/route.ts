import { NextResponse } from 'next/server';
import { OrderStatus } from '@prisma/client';
import { requireAdmin } from '@/lib/admin-auth';
import { prisma } from '@/lib/prisma';

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [
      totalUsers,
      activeUsers,
      paidOrdersAgg,
      pendingOrders,
      consumedTodayAgg,
      enabledModels,
      rules,
      recentOrders,
      recentLedgers,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { status: 'ACTIVE' } }),
      prisma.order.aggregate({
        where: { status: OrderStatus.PAID },
        _sum: { amountCents: true, credits: true },
        _count: true,
      }),
      prisma.order.count({ where: { status: OrderStatus.PENDING } }),
      prisma.creditLedger.aggregate({
        where: { type: 'CONSUME', createdAt: { gte: startOfToday } },
        _sum: { amount: true },
      }),
      prisma.modelConfig.count({ where: { enabled: true } }),
      prisma.creditRule.findMany({ orderBy: { action: 'asc' } }),
      prisma.order.findMany({
        take: 6,
        orderBy: { createdAt: 'desc' },
        include: { user: { select: { nickname: true, email: true } }, package: { select: { name: true } } },
      }),
      prisma.creditLedger.findMany({
        take: 8,
        orderBy: { createdAt: 'desc' },
        include: { user: { select: { nickname: true, email: true } } },
      }),
    ]);

    return NextResponse.json({
      totalUsers,
      activeUsers,
      totalRevenueCents: paidOrdersAgg._sum.amountCents ?? 0,
      paidOrderCount: paidOrdersAgg._count,
      pendingOrders,
      consumedToday: Math.abs(consumedTodayAgg._sum.amount ?? 0),
      enabledModels,
      rules,
      recentOrders,
      recentLedgers,
    });
  } catch (error) {
    console.error('[admin/stats]', error);
    return NextResponse.json({ error: '无法连接数据库或读取统计失败，请检查 DATABASE_URL 配置' }, { status: 500 });
  }
}
