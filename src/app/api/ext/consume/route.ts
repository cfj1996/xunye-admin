import { NextResponse } from 'next/server';
import { CreditAction, LedgerType } from '@prisma/client';
import { z } from 'zod';
import { authenticateExtUser } from '@/lib/ext-auth';
import { prisma } from '@/lib/prisma';

const consumeSchema = z.object({
  action: z.enum(['AI_CHAT', 'WORKFLOW_RUN', 'SCHEDULE_RUN', 'WORKFLOW_DISCOVER']),
  modelId: z.string().optional(),
  modelConfigId: z.string().optional(),
  refId: z.string().max(100).optional(),
  remark: z.string().max(200).optional(),
});

export async function POST(req: Request) {
  const auth = await authenticateExtUser(req);
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const parsed = consumeSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: '扣费参数不正确' }, { status: 400 });
  }

  const rule = await prisma.creditRule.findUnique({ where: { action: parsed.data.action as CreditAction } });
  let cost = rule?.enabled ? rule.cost : 0;

  let matchedModel: { id: string; name: string; modelId: string; provider: string; creditCost: number } | null = null;
  if (parsed.data.action === 'AI_CHAT') {
    matchedModel = parsed.data.modelConfigId
      ? await prisma.modelConfig.findFirst({
          where: { id: parsed.data.modelConfigId, enabled: true },
          select: { id: true, name: true, modelId: true, provider: true, creditCost: true },
        })
      : parsed.data.modelId
        ? await prisma.modelConfig.findFirst({
            where: { modelId: parsed.data.modelId, enabled: true },
            select: { id: true, name: true, modelId: true, provider: true, creditCost: true },
          })
        : null;
    if (matchedModel) cost = matchedModel.creditCost;
  }

  if (cost <= 0) {
    return NextResponse.json({ ok: true, deducted: 0, credits: auth.user.credits });
  }

  try {
    const result = await prisma.$transaction(async tx => {
      const fresh = await tx.user.findUnique({ where: { id: auth.user.id } });
      if (!fresh || fresh.credits < cost) {
        throw new Error('INSUFFICIENT_CREDITS');
      }
      const updated = await tx.user.update({
        where: { id: fresh.id },
        data: { credits: { decrement: cost } },
      });
      const ledger = await tx.creditLedger.create({
        data: {
          userId: fresh.id,
          type: LedgerType.CONSUME,
          amount: -cost,
          balanceAfter: updated.credits,
          action: parsed.data.action,
          modelConfigId: matchedModel?.id ?? parsed.data.modelConfigId ?? null,
          modelName: matchedModel?.name ?? null,
          modelId: matchedModel?.modelId ?? parsed.data.modelId ?? null,
          provider: matchedModel?.provider ?? null,
          refId: parsed.data.refId,
          remark:
            parsed.data.remark?.trim() ||
            (matchedModel
              ? `调用模型「${matchedModel.name}」消耗 ${cost} 积分`
              : `${rule?.name ?? parsed.data.action}消耗 ${cost} 积分`),
        },
      });
      return { ok: true, deducted: cost, credits: updated.credits, ledger };
    });

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof Error && err.message === 'INSUFFICIENT_CREDITS') {
      return NextResponse.json(
        { error: '积分不足，请先每日签到领取或购买积分套餐', code: 'INSUFFICIENT_CREDITS', required: cost },
        { status: 402 },
      );
    }
    throw err;
  }
}
