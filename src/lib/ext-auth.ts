import { UserStatus } from '@prisma/client';
import { prisma } from './prisma';

export async function authenticateExtUser(req: Request) {
  const header = req.headers.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return { error: '请先配置账号 Token', status: 401 as const };

  const user = await prisma.user.findUnique({ where: { apiToken: token } });
  if (!user) return { error: '无效的账号 Token', status: 401 as const };
  if (user.status !== UserStatus.ACTIVE) return { error: '该账号已被禁用', status: 403 as const };

  return { user };
}
