import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin-auth';
import { generateApiToken, hashPassword } from '@/lib/password';
import { prisma } from '@/lib/prisma';

const createUserSchema = z.object({
  email: z.string().email(),
  nickname: z.string().min(1).max(60),
  password: z.string().min(6).max(120).optional(),
  credits: z.number().int().min(0).default(100),
  role: z.enum(['USER', 'ADMIN']).default('USER'),
});

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const q = searchParams.get('q')?.trim() ?? '';

  const users = await prisma.user.findMany({
    where: q
      ? {
          OR: [
            { email: { contains: q, mode: 'insensitive' } },
            { username: { contains: q, mode: 'insensitive' } },
            { nickname: { contains: q, mode: 'insensitive' } },
          ],
        }
      : undefined,
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      email: true,
      username: true,
      nickname: true,
      avatarUrl: true,
      role: true,
      status: true,
      credits: true,
      apiToken: true,
      googleId: true,
      lastCheckInAt: true,
      createdAt: true,
      _count: { select: { orders: true, ledgers: true } },
    },
  });

  return NextResponse.json({ users });
}

export async function POST(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const parsed = createUserSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: '参数格式不正确', details: parsed.error.flatten() }, { status: 400 });
  }

  const email = parsed.data.email.trim().toLowerCase();
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) {
    return NextResponse.json({ error: '该邮箱已存在' }, { status: 409 });
  }

  const user = await prisma.user.create({
    data: {
      email,
      nickname: parsed.data.nickname.trim(),
      credits: parsed.data.credits,
      role: parsed.data.role,
      apiToken: generateApiToken(),
      ...(parsed.data.password ? { passwordHash: hashPassword(parsed.data.password) } : {}),
    },
    select: {
      id: true,
      email: true,
      username: true,
      nickname: true,
      role: true,
      status: true,
      credits: true,
      apiToken: true,
      createdAt: true,
    },
  });
  return NextResponse.json({ user }, { status: 201 });
}
