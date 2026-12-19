import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin-auth';
import { prisma } from '@/lib/prisma';

const packageSchema = z.object({
  name: z.string().min(1).max(60),
  credits: z.number().int().min(1),
  bonusCredits: z.number().int().min(0).default(0),
  priceCents: z.number().int().min(1),
  badge: z.string().max(30).default(''),
  creemProductId: z.string().max(120).default(''),
  sortOrder: z.number().int().default(0),
  enabled: z.boolean().default(true),
});

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const packages = await prisma.creditPackage.findMany({ orderBy: [{ sortOrder: 'asc' }, { priceCents: 'asc' }] });
  return NextResponse.json({ packages });
}

export async function POST(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const parsed = packageSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: '套餐参数不正确' }, { status: 400 });
  }
  const pkg = await prisma.creditPackage.create({ data: parsed.data });
  return NextResponse.json({ package: pkg }, { status: 201 });
}
