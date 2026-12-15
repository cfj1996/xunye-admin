import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET() {
  const packages = await prisma.creditPackage.findMany({
    where: { enabled: true },
    orderBy: [{ sortOrder: 'asc' }, { priceCents: 'asc' }],
  });
  return NextResponse.json({ packages });
}
