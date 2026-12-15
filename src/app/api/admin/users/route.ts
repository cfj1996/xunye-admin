import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';

const createUserSchema = z.object({
  email: z.string().email(),
  nickname: z.string().min(1).max(60),
  credits: z.number().int().min(0).default(100),
  role: z.enum(['USER', 'ADMIN']).default('USER'),
});

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get('q')?.trim() ?? '';

  const users = await prisma.user.findMany({
    where: q
      ? {
          OR: [
            { email: { contains: q, mode: 'insensitive' } },
            { nickname: { contains: q, mode: 'insensitive' } },
          ],
        }
      : undefined,
    orderBy: { createdAt: 'desc' },
    include: {
      _count: { select: { orders: true, ledgers: true } },
    },
  });

  return NextResponse.json({ users });
}

export async function POST(req: Request) {
  const parsed = createUserSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: '参数格式不正确', details: parsed.error.flatten() }, { status: 400 });
  }

  const exists = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (exists) {
    return NextResponse.json({ error: '该邮箱已存在' }, { status: 409 });
  }

  const user = await prisma.user.create({ data: parsed.data });
  return NextResponse.json({ user }, { status: 201 });
}
