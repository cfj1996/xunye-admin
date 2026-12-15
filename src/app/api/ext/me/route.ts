import { NextResponse } from 'next/server';
import { authenticateExtUser } from '@/lib/ext-auth';
import { isSameUtcDay } from '@/lib/format';
import { prisma } from '@/lib/prisma';

export async function GET(req: Request) {
  const auth = await authenticateExtUser(req);
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const [rules, ledgers] = await Promise.all([
    prisma.creditRule.findMany({ where: { enabled: true }, orderBy: { action: 'asc' } }),
    prisma.creditLedger.findMany({
      where: { userId: auth.user.id },
      orderBy: { createdAt: 'desc' },
      take: 30,
    }),
  ]);

  const checkedInToday = auth.user.lastCheckInAt ? isSameUtcDay(auth.user.lastCheckInAt, new Date()) : false;

  return NextResponse.json({
    user: {
      id: auth.user.id,
      email: auth.user.email,
      nickname: auth.user.nickname,
      credits: auth.user.credits,
      checkedInToday,
      lastCheckInAt: auth.user.lastCheckInAt,
    },
    rules,
    ledgers,
  });
}
