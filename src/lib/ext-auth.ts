import { UserStatus } from '@prisma/client';
import { prisma } from './prisma';

export function extractExtToken(req: Request): string {
  const authHeader = req.headers.get('authorization') ?? '';
  if (authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }

  const xApiKey = req.headers.get('x-api-key')?.trim();
  if (xApiKey) return xApiKey;

  const xGoogKey = req.headers.get('x-goog-api-key')?.trim();
  if (xGoogKey) return xGoogKey;

  try {
    const url = new URL(req.url);
    const queryKey = url.searchParams.get('key')?.trim();
    if (queryKey) return queryKey;
  } catch {
    // Ignore malformed URL
  }

  return '';
}

export async function authenticateExtUser(req: Request) {
  const token = extractExtToken(req);
  if (!token) return { error: '请先登录账号', status: 401 as const };

  const user = await prisma.user.findUnique({ where: { apiToken: token } });
  if (!user) return { error: '登录状态已失效，请重新登录', status: 401 as const };
  if (user.status !== UserStatus.ACTIVE) return { error: '该账号已被禁用', status: 403 as const };

  return { user };
}
