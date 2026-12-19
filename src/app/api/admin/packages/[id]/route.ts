import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin-auth';
import { prisma } from '@/lib/prisma';

const patchPackageSchema = z.object({
  name: z.string().min(1).max(60).optional(),
  credits: z.number().int().min(1).optional(),
  bonusCredits: z.number().int().min(0).optional(),
  priceCents: z.number().int().min(1).optional(),
  badge: z.string().max(30).optional(),
  creemProductId: z.string().max(120).optional(),
  sortOrder: z.number().int().optional(),
  enabled: z.boolean().optional(),
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const parsed = patchPackageSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: '套餐参数不正确' }, { status: 400 });
  }
  const pkg = await prisma.creditPackage.update({ where: { id }, data: parsed.data });
  return NextResponse.json({ package: pkg });
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  await prisma.creditPackage.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
