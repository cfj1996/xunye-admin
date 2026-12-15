import { NextResponse } from 'next/server';
import { CreditAction, LedgerType, type Prisma } from '@prisma/client';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin-auth';
import { prisma } from '@/lib/prisma';

const updateRuleSchema = z.object({
  action: z.nativeEnum(CreditAction),
  cost: z.number().int().min(0).max(10000),
  enabled: z.boolean().optional(),
  description: z.string().max(200).optional(),
});

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const type = searchParams.get('type')?.trim() || undefined;
  const userId = searchParams.get('userId')?.trim() || undefined;
  const modelConfigId = searchParams.get('modelConfigId')?.trim() || undefined;
  const modelId = searchParams.get('modelId')?.trim() || undefined;
  const onlyModel = searchParams.get('onlyModel') === '1';
  const q = searchParams.get('q')?.trim() || '';

  const where: Prisma.CreditLedgerWhereInput = {};
  if (type && Object.values(LedgerType).includes(type as LedgerType)) {
    where.type = type as LedgerType;
  }
  if (userId) where.userId = userId;
  if (modelConfigId) where.modelConfigId = modelConfigId;
  if (modelId) where.modelId = modelId;
  if (onlyModel) {
    where.OR = [{ modelConfigId: { not: null } }, { modelId: { not: null } }, { action: 'AI_CHAT' }];
  }
  if (q) {
    where.AND = [
      ...(Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : []),
      {
        OR: [
          { remark: { contains: q, mode: 'insensitive' } },
          { modelName: { contains: q, mode: 'insensitive' } },
          { modelId: { contains: q, mode: 'insensitive' } },
          { provider: { contains: q, mode: 'insensitive' } },
          { user: { nickname: { contains: q, mode: 'insensitive' } } },
          { user: { email: { contains: q, mode: 'insensitive' } } },
          { user: { username: { contains: q, mode: 'insensitive' } } },
        ],
      },
    ];
  }

  const [rules, ledgers, allModelConsumeLedgers, allUserLedgers, models, users] = await Promise.all([
    prisma.creditRule.findMany({ orderBy: { action: 'asc' } }),
    prisma.creditLedger.findMany({
      where,
      take: 200,
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, nickname: true, email: true, username: true } },
      },
    }),
    prisma.creditLedger.findMany({
      where: {
        type: LedgerType.CONSUME,
        OR: [{ modelConfigId: { not: null } }, { modelId: { not: null } }, { action: 'AI_CHAT' }],
      },
      select: {
        modelConfigId: true,
        modelName: true,
        modelId: true,
        provider: true,
        amount: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.creditLedger.findMany({
      select: {
        userId: true,
        type: true,
        amount: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.modelConfig.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, name: true, modelId: true, provider: true, creditCost: true, enabled: true },
    }),
    prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
      select: { id: true, nickname: true, email: true, username: true, credits: true, role: true, status: true },
    }),
  ]);

  // Aggregate model credit usage
  const modelMap = new Map<
    string,
    {
      key: string;
      modelConfigId: string | null;
      modelName: string;
      modelId: string;
      provider: string;
      callCount: number;
      totalCredits: number;
      lastUsedAt: string | null;
    }
  >();

  for (const m of models) {
    modelMap.set(m.id, {
      key: m.id,
      modelConfigId: m.id,
      modelName: m.name,
      modelId: m.modelId,
      provider: m.provider,
      callCount: 0,
      totalCredits: 0,
      lastUsedAt: null,
    });
  }

  for (const row of allModelConsumeLedgers) {
    const key = row.modelConfigId || (row.modelId ? `id:${row.modelId}` : 'unknown');
    const existing = modelMap.get(key) ?? {
      key,
      modelConfigId: row.modelConfigId,
      modelName: row.modelName || row.modelId || '未关联模型（历史对话）',
      modelId: row.modelId || '-',
      provider: row.provider || '-',
      callCount: 0,
      totalCredits: 0,
      lastUsedAt: null,
    };
    existing.callCount += 1;
    existing.totalCredits += Math.abs(row.amount);
    const iso = row.createdAt.toISOString();
    if (!existing.lastUsedAt || iso > existing.lastUsedAt) existing.lastUsedAt = iso;
    modelMap.set(key, existing);
  }

  const modelSummary = [...modelMap.values()].sort(
    (a, b) => b.totalCredits - a.totalCredits || b.callCount - a.callCount,
  );

  // Aggregate per-account credit usage
  const userStatsMap = new Map<
    string,
    {
      totalConsumed: number;
      consumeCount: number;
      totalEarned: number;
      ledgerCount: number;
      lastActivityAt: string | null;
    }
  >();

  for (const row of allUserLedgers) {
    const stat = userStatsMap.get(row.userId) ?? {
      totalConsumed: 0,
      consumeCount: 0,
      totalEarned: 0,
      ledgerCount: 0,
      lastActivityAt: null,
    };
    stat.ledgerCount += 1;
    if (row.type === LedgerType.CONSUME) {
      stat.totalConsumed += Math.abs(row.amount);
      stat.consumeCount += 1;
    } else if (row.amount > 0) {
      stat.totalEarned += row.amount;
    }
    const iso = row.createdAt.toISOString();
    if (!stat.lastActivityAt || iso > stat.lastActivityAt) stat.lastActivityAt = iso;
    userStatsMap.set(row.userId, stat);
  }

  const userSummary = users
    .map(u => {
      const stat = userStatsMap.get(u.id);
      return {
        userId: u.id,
        nickname: u.nickname,
        email: u.email,
        username: u.username,
        role: u.role,
        status: u.status,
        currentCredits: u.credits,
        totalConsumed: stat?.totalConsumed ?? 0,
        consumeCount: stat?.consumeCount ?? 0,
        totalEarned: stat?.totalEarned ?? 0,
        ledgerCount: stat?.ledgerCount ?? 0,
        lastActivityAt: stat?.lastActivityAt ?? null,
      };
    })
    .sort((a, b) => b.totalConsumed - a.totalConsumed || b.ledgerCount - a.ledgerCount);

  return NextResponse.json({
    rules,
    ledgers,
    modelSummary,
    userSummary,
    models,
    users,
  });
}

export async function PATCH(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const parsed = updateRuleSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: '规则参数不正确' }, { status: 400 });
  }

  const rule = await prisma.creditRule.update({
    where: { action: parsed.data.action },
    data: {
      cost: parsed.data.cost,
      ...(parsed.data.enabled !== undefined ? { enabled: parsed.data.enabled } : {}),
      ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
    },
  });

  return NextResponse.json({ rule });
}
