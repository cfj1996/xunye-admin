import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET() {
  const models = await prisma.modelConfig.findMany({
    where: { enabled: true },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    select: {
      id: true,
      name: true,
      provider: true,
      modelId: true,
      creditCost: true,
      isDefault: true,
    },
  });
  return NextResponse.json({ models });
}
