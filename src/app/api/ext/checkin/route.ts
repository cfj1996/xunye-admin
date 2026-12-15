import { NextResponse } from 'next/server';
import { CreditAction, LedgerType } from '@prisma/client';
import { authenticateExtUser } from '@/lib/ext-auth';
import { isSameUtcDay } from '@/lib/format';
import { prisma } from '@/lib/prisma';

export async function POST(req: Request) {
  const auth = await authenticateExtUser(req);
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const now = new Date();
  if (auth.user.lastCheckInAt && isSameUtcDay(auth.user.lastCheckInAt, now)) {
    return NextResponse.json({ error: '今天已经签到领过积分了，明天再来吧' }, { status: 409 });
  }

  const rule = await prisma.creditRule.findUnique({ where: { action: CreditAction.DAILY_CHECKIN } });
  const reward = rule?.enabled ? rule.cost : 20;

  const result = await prisma.$transaction(async tx => {
    const fresh = await tx.user.findUnique({ where: { id: auth.user.id } });
    if (!fresh) throw new Error('USER_NOT_FOUND');
    if (fresh.lastCheckInAt && isSameUtcDay(fresh.lastCheckInAt, now)) {
      throw new Error('ALREADY_CHECKED_IN');
    }
    const updated = await tx.user.update({
      where: { id: fresh.id },
      data: { credits: { increment: reward }, lastCheckInAt: now },
    });
    const ledger = await tx.creditLedger.create({
      data: {
        userId: fresh.id,
        type: LedgerType.CHECKIN,
        amount: reward,
        balanceAfter: updated.credits,
        action: CreditAction.DAILY_CHECKIN,
        remark: `每日免费签到领取 +${reward} 积分`,
      },
    });
    return { credits: updated.credits, reward, ledger };
  });

  return NextResponse.json(result);
}
