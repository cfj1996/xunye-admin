import { NextResponse } from 'next/server';
import { CreditAction } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';

const updateRuleSchema = z.object({
  action: z.nativeEnum(CreditAction),
  cost: z.number().int().min(0).max(10000),
  enabled: z.boolean().optional(),
  description: z.string().max(200).optional(),
});

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const type = searchParams.get('type') || undefined;

  const [rules, ledgers] = await Promise.all([
    prisma.creditRule.findMany({ orderBy: { action: 'asc' } }),
    prisma.creditLedger.findMany({
      where: type ? { type: type as never } : undefined,
      take: 100,
      orderBy: { createdAt: 'desc' },
      include: { user: { select: { nickname: true, email: true } } },
    }),
  ]);

  return NextResponse.json({ rules, ledgers });
}

export async function PATCH(req: Request) {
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
