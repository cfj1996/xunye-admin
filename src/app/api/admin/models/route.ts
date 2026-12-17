import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin-auth';
import { maskApiKey } from '@/lib/format';
import { prisma } from '@/lib/prisma';

const createModelSchema = z.object({
  name: z.string().min(1).max(80),
  provider: z.string().min(1).max(40),
  modelId: z.string().min(1).max(120),
  baseUrl: z.string().max(300).default(''),
  apiKey: z.string().max(500).default(''),
  creditCost: z.number().int().min(0).max(1000).default(1),
  inputPricePer1M: z.number().min(0).max(10000).default(2.0),
  outputPricePer1M: z.number().min(0).max(10000).default(8.0),
  markupMultiplier: z.number().min(0.1).max(20).default(2.0),
  enabled: z.boolean().default(true),
  isDefault: z.boolean().default(false),
  sortOrder: z.number().int().default(0),
});

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const rows = await prisma.modelConfig.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] });
  const models = rows.map(row => ({
    ...row,
    apiKey: maskApiKey(row.apiKey),
    hasApiKey: row.apiKey.trim().length > 0,
  }));
  return NextResponse.json({ models });
}

export async function POST(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const parsed = createModelSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: '模型参数不正确' }, { status: 400 });
  }

  const model = await prisma.$transaction(async tx => {
    if (parsed.data.isDefault) {
      await tx.modelConfig.updateMany({ data: { isDefault: false } });
    }
    return tx.modelConfig.create({ data: parsed.data });
  });

  return NextResponse.json(
    { model: { ...model, apiKey: maskApiKey(model.apiKey), hasApiKey: model.apiKey.trim().length > 0 } },
    { status: 201 },
  );
}
