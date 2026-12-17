import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin-auth';
import { maskApiKey } from '@/lib/format';
import { prisma } from '@/lib/prisma';

const patchModelSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  provider: z.string().min(1).max(40).optional(),
  modelId: z.string().min(1).max(120).optional(),
  baseUrl: z.string().max(300).optional(),
  apiKey: z.string().max(500).optional(),
  creditCost: z.number().int().min(0).max(1000).optional(),
  inputPricePer1M: z.number().min(0).max(10000).optional(),
  outputPricePer1M: z.number().min(0).max(10000).optional(),
  markupMultiplier: z.number().min(0.1).max(20).optional(),
  enabled: z.boolean().optional(),
  isDefault: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const parsed = patchModelSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: '模型参数不正确' }, { status: 400 });
  }

  const { apiKey, ...rest } = parsed.data;

  const model = await prisma.$transaction(async tx => {
    if (rest.isDefault) {
      await tx.modelConfig.updateMany({ where: { id: { not: id } }, data: { isDefault: false } });
    }
    return tx.modelConfig.update({
      where: { id },
      data: {
        ...rest,
        ...(apiKey !== undefined && apiKey.trim() !== '' ? { apiKey: apiKey.trim() } : {}),
      },
    });
  });

  return NextResponse.json({
    model: { ...model, apiKey: maskApiKey(model.apiKey), hasApiKey: model.apiKey.trim().length > 0 },
  });
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  await prisma.modelConfig.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
