import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET() {
  const rows = await prisma.modelConfig.findMany({
    where: { enabled: true },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    select: {
      id: true,
      name: true,
      provider: true,
      modelId: true,
      apiKey: true,
      creditCost: true,
      isDefault: true,
    },
  });

  const models = rows.map(({ apiKey, ...rest }) => ({
    ...rest,
    hasApiKey: apiKey.trim().length > 0,
  }));

  return NextResponse.json({ models });
}
