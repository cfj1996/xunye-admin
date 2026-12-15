import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin-auth';
import { maskApiKey } from '@/lib/format';
import { prisma } from '@/lib/prisma';

const batchCreateSchema = z.object({
  provider: z.string().min(1).max(40),
  baseUrl: z.string().max(300).default(''),
  apiKey: z.string().max(500).default(''),
  reuseModelId: z.string().optional(),
  models: z
    .array(
      z.object({
        name: z.string().min(1).max(80),
        modelId: z.string().min(1).max(120),
        creditCost: z.number().int().min(0).max(1000).default(5),
      }),
    )
    .min(1)
    .max(50),
});

const batchUpdateKeySchema = z.object({
  provider: z.string().min(1).max(40),
  baseUrl: z.string().max(300).optional(),
  apiKey: z.string().max(500).optional(),
});

export async function POST(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const parsed = batchCreateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: '批量添加参数不正确' }, { status: 400 });
  }

  let resolvedKey = parsed.data.apiKey.trim();
  let resolvedBaseUrl = parsed.data.baseUrl.trim();
  if (!resolvedKey && parsed.data.reuseModelId) {
    const donor = await prisma.modelConfig.findUnique({ where: { id: parsed.data.reuseModelId } });
    if (donor) {
      resolvedKey = donor.apiKey.trim();
      if (!resolvedBaseUrl) resolvedBaseUrl = donor.baseUrl.trim();
    }
  }

  const created = await prisma.$transaction(async tx => {
    const existingAll = await tx.modelConfig.findMany({
      select: { id: true, provider: true, modelId: true, isDefault: true },
    });
    const existingKeys = new Set(existingAll.map(m => `${m.provider}::${m.modelId}`));
    let hasDefault = existingAll.some(m => m.isDefault);

    const rows = [];
    for (const item of parsed.data.models) {
      const key = `${parsed.data.provider}::${item.modelId.trim()}`;
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);

      const isDefault = !hasDefault;
      if (isDefault) hasDefault = true;

      const row = await tx.modelConfig.create({
        data: {
          name: item.name.trim(),
          provider: parsed.data.provider,
          modelId: item.modelId.trim(),
          baseUrl: resolvedBaseUrl,
          apiKey: resolvedKey,
          creditCost: item.creditCost,
          enabled: true,
          isDefault,
        },
      });
      rows.push({
        ...row,
        apiKey: maskApiKey(row.apiKey),
        hasApiKey: row.apiKey.trim().length > 0,
      });
    }
    return rows;
  });

  return NextResponse.json({ created, count: created.length }, { status: 201 });
}

export async function PATCH(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const parsed = batchUpdateKeySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: '更新参数不正确' }, { status: 400 });
  }

  const data: Record<string, string> = {};
  if (parsed.data.apiKey && parsed.data.apiKey.trim()) data.apiKey = parsed.data.apiKey.trim();
  if (parsed.data.baseUrl !== undefined) data.baseUrl = parsed.data.baseUrl.trim();

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: '请填写要更新的 API Key 或 Base URL' }, { status: 400 });
  }

  const res = await prisma.modelConfig.updateMany({
    where: { provider: parsed.data.provider },
    data,
  });

  return NextResponse.json({ updatedCount: res.count });
}
