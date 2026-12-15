import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentAdmin } from '@/lib/admin-auth';
import { hashPassword, verifyPassword } from '@/lib/password';
import { prisma } from '@/lib/prisma';

const passwordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6).max(120),
});

export async function POST(req: Request) {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.json({ error: '请先登录管理后台' }, { status: 401 });
  }

  const parsed = passwordSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: '新密码至少 6 位' }, { status: 400 });
  }

  const full = await prisma.user.findUnique({ where: { id: admin.id } });
  if (!full || !verifyPassword(parsed.data.currentPassword, full.passwordHash)) {
    return NextResponse.json({ error: '原密码不正确' }, { status: 400 });
  }

  await prisma.user.update({
    where: { id: admin.id },
    data: { passwordHash: hashPassword(parsed.data.newPassword) },
  });

  return NextResponse.json({ ok: true });
}
