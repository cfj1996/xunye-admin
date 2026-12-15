import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin-auth';
import { getAppSettings, updateAppSettings } from '@/lib/settings';

const patchSettingsSchema = z.object({
  googleClientId: z.string().max(300).optional(),
  allowInstantPayment: z.boolean().optional(),
  registerBonusCredits: z.number().int().min(0).max(100000).optional(),
});

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const settings = await getAppSettings();
  return NextResponse.json({ settings });
}

export async function PATCH(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const parsed = patchSettingsSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: '设置参数不正确' }, { status: 400 });
  }

  const settings = await updateAppSettings(parsed.data);
  return NextResponse.json({ settings });
}
