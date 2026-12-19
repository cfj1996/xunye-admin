import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin-auth';
import { getAppSettings, toSafeAdminSettings, updateAppSettings } from '@/lib/settings';

const patchSettingsSchema = z.object({
  googleClientId: z.string().max(300).optional(),
  allowInstantPayment: z.boolean().optional(),
  registerBonusCredits: z.number().int().min(0).max(100000).optional(),
  publicBaseUrl: z.string().max(300).optional(),

  alipayEnabled: z.boolean().optional(),
  alipayAppId: z.string().max(100).optional(),
  alipayPrivateKey: z.string().max(8000).optional(),
  alipayPublicKey: z.string().max(4000).optional(),
  alipaySandbox: z.boolean().optional(),

  wechatEnabled: z.boolean().optional(),
  wechatAppId: z.string().max(100).optional(),
  wechatMchId: z.string().max(100).optional(),
  wechatSerialNo: z.string().max(200).optional(),
  wechatPrivateKey: z.string().max(8000).optional(),
  wechatApiV3Key: z.string().max(200).optional(),
  wechatPlatformPublicKey: z.string().max(4000).optional(),

  creemEnabled: z.boolean().optional(),
  creemApiKey: z.string().max(300).optional(),
  creemWebhookSecret: z.string().max(300).optional(),
});

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const settings = await getAppSettings();
  return NextResponse.json({ settings: toSafeAdminSettings(settings) });
}

export async function PATCH(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const parsed = patchSettingsSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: '设置参数不正确' }, { status: 400 });
  }

  const settings = await updateAppSettings(parsed.data);
  return NextResponse.json({ settings: toSafeAdminSettings(settings) });
}
