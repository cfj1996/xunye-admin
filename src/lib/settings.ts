import { prisma } from './prisma';

export type ConfiguredPaymentMethod = 'ALIPAY' | 'WECHAT' | 'CREEM';

export interface PaymentSettings {
  publicBaseUrl: string;
  // Alipay official direct (alipay.trade.page.pay)
  alipayEnabled: boolean;
  alipayAppId: string;
  alipayPrivateKey: string;
  alipayPublicKey: string;
  alipaySandbox: boolean;
  // WeChat Pay V3 Native QR
  wechatEnabled: boolean;
  wechatAppId: string;
  wechatMchId: string;
  wechatSerialNo: string;
  wechatPrivateKey: string;
  wechatApiV3Key: string;
  wechatPlatformPublicKey: string;
  // Creem (Global Cards + Alipay, Merchant of Record)
  creemEnabled: boolean;
  creemApiKey: string;
  creemWebhookSecret: string;
}

export interface AppSettings extends PaymentSettings {
  googleClientId: string;
  allowInstantPayment: boolean;
  registerBonusCredits: number;
}

export interface SafeAdminSettings extends Omit<
  AppSettings,
  'alipayPrivateKey' | 'alipayPublicKey' | 'wechatPrivateKey' | 'wechatApiV3Key' | 'wechatPlatformPublicKey' | 'creemApiKey' | 'creemWebhookSecret'
> {
  hasAlipayPrivateKey: boolean;
  hasAlipayPublicKey: boolean;
  hasWechatPrivateKey: boolean;
  hasWechatApiV3Key: boolean;
  hasWechatPlatformPublicKey: boolean;
  hasCreemApiKey: boolean;
  hasCreemWebhookSecret: boolean;
  enabledPaymentMethods: ConfiguredPaymentMethod[];
}

export const SETTING_KEYS = {
  GOOGLE_CLIENT_ID: 'google_client_id',
  ALLOW_INSTANT_PAYMENT: 'allow_instant_payment',
  REGISTER_BONUS_CREDITS: 'register_bonus_credits',
  PUBLIC_BASE_URL: 'public_base_url',

  ALIPAY_ENABLED: 'alipay_enabled',
  ALIPAY_APP_ID: 'alipay_app_id',
  ALIPAY_PRIVATE_KEY: 'alipay_private_key',
  ALIPAY_PUBLIC_KEY: 'alipay_public_key',
  ALIPAY_SANDBOX: 'alipay_sandbox',

  WECHAT_ENABLED: 'wechat_enabled',
  WECHAT_APP_ID: 'wechat_app_id',
  WECHAT_MCH_ID: 'wechat_mch_id',
  WECHAT_SERIAL_NO: 'wechat_serial_no',
  WECHAT_PRIVATE_KEY: 'wechat_private_key',
  WECHAT_API_V3_KEY: 'wechat_api_v3_key',
  WECHAT_PLATFORM_PUBLIC_KEY: 'wechat_platform_public_key',

  CREEM_ENABLED: 'creem_enabled',
  CREEM_API_KEY: 'creem_api_key',
  CREEM_WEBHOOK_SECRET: 'creem_webhook_secret',
} as const;

function parseBool(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined || raw === '') return fallback;
  const lower = raw.trim().toLowerCase();
  return lower !== 'false' && lower !== '0' && lower !== 'no';
}

function readStr(map: Map<string, string>, key: string, envFallback?: string): string {
  return (map.get(key) ?? envFallback ?? '').trim();
}

export async function getAppSettings(): Promise<AppSettings> {
  const rows = await prisma.systemSetting.findMany({
    where: { key: { in: Object.values(SETTING_KEYS) } },
  });
  const map = new Map(rows.map(r => [r.key, r.value]));

  const googleClientId = readStr(map, SETTING_KEYS.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_ID);
  const allowInstantPayment = parseBool(
    map.get(SETTING_KEYS.ALLOW_INSTANT_PAYMENT) ?? process.env.ALLOW_INSTANT_PAYMENT,
    true,
  );

  const bonusRaw = map.get(SETTING_KEYS.REGISTER_BONUS_CREDITS) ?? process.env.REGISTER_BONUS_CREDITS ?? '100';
  const parsedBonus = Number.parseInt(bonusRaw, 10);
  const registerBonusCredits = Number.isFinite(parsedBonus) && parsedBonus >= 0 ? parsedBonus : 100;

  const publicBaseUrl = readStr(map, SETTING_KEYS.PUBLIC_BASE_URL, process.env.PUBLIC_BASE_URL).replace(/\/+$/, '');

  return {
    googleClientId,
    allowInstantPayment,
    registerBonusCredits,
    publicBaseUrl,

    alipayEnabled: parseBool(map.get(SETTING_KEYS.ALIPAY_ENABLED) ?? process.env.ALIPAY_ENABLED, false),
    alipayAppId: readStr(map, SETTING_KEYS.ALIPAY_APP_ID, process.env.ALIPAY_APP_ID),
    alipayPrivateKey: readStr(map, SETTING_KEYS.ALIPAY_PRIVATE_KEY, process.env.ALIPAY_PRIVATE_KEY),
    alipayPublicKey: readStr(map, SETTING_KEYS.ALIPAY_PUBLIC_KEY, process.env.ALIPAY_PUBLIC_KEY),
    alipaySandbox: parseBool(map.get(SETTING_KEYS.ALIPAY_SANDBOX) ?? process.env.ALIPAY_SANDBOX, false),

    wechatEnabled: parseBool(map.get(SETTING_KEYS.WECHAT_ENABLED) ?? process.env.WECHAT_ENABLED, false),
    wechatAppId: readStr(map, SETTING_KEYS.WECHAT_APP_ID, process.env.WECHAT_APP_ID),
    wechatMchId: readStr(map, SETTING_KEYS.WECHAT_MCH_ID, process.env.WECHAT_MCH_ID),
    wechatSerialNo: readStr(map, SETTING_KEYS.WECHAT_SERIAL_NO, process.env.WECHAT_SERIAL_NO),
    wechatPrivateKey: readStr(map, SETTING_KEYS.WECHAT_PRIVATE_KEY, process.env.WECHAT_PRIVATE_KEY),
    wechatApiV3Key: readStr(map, SETTING_KEYS.WECHAT_API_V3_KEY, process.env.WECHAT_API_V3_KEY),
    wechatPlatformPublicKey: readStr(
      map,
      SETTING_KEYS.WECHAT_PLATFORM_PUBLIC_KEY,
      process.env.WECHAT_PLATFORM_PUBLIC_KEY,
    ),

    creemEnabled: parseBool(map.get(SETTING_KEYS.CREEM_ENABLED) ?? process.env.CREEM_ENABLED, false),
    creemApiKey: readStr(map, SETTING_KEYS.CREEM_API_KEY, process.env.CREEM_API_KEY),
    creemWebhookSecret: readStr(map, SETTING_KEYS.CREEM_WEBHOOK_SECRET, process.env.CREEM_WEBHOOK_SECRET),
  };
}

export function isAlipayReady(s: PaymentSettings): boolean {
  return Boolean(s.alipayEnabled && s.alipayAppId && s.alipayPrivateKey && s.alipayPublicKey);
}

export function isWechatReady(s: PaymentSettings): boolean {
  return Boolean(s.wechatEnabled && s.wechatAppId && s.wechatMchId && s.wechatSerialNo && s.wechatPrivateKey && s.wechatApiV3Key);
}

export function isCreemReady(s: PaymentSettings): boolean {
  return Boolean(s.creemEnabled && s.creemApiKey && s.creemWebhookSecret);
}

export function getEnabledPaymentMethods(s: PaymentSettings): ConfiguredPaymentMethod[] {
  const list: ConfiguredPaymentMethod[] = [];
  if (isWechatReady(s)) list.push('WECHAT');
  if (isAlipayReady(s)) list.push('ALIPAY');
  if (isCreemReady(s)) list.push('CREEM');
  return list;
}

export function toSafeAdminSettings(s: AppSettings): SafeAdminSettings {
  return {
    googleClientId: s.googleClientId,
    allowInstantPayment: s.allowInstantPayment,
    registerBonusCredits: s.registerBonusCredits,
    publicBaseUrl: s.publicBaseUrl,
    alipayEnabled: s.alipayEnabled,
    alipayAppId: s.alipayAppId,
    alipaySandbox: s.alipaySandbox,
    hasAlipayPrivateKey: Boolean(s.alipayPrivateKey),
    hasAlipayPublicKey: Boolean(s.alipayPublicKey),
    wechatEnabled: s.wechatEnabled,
    wechatAppId: s.wechatAppId,
    wechatMchId: s.wechatMchId,
    wechatSerialNo: s.wechatSerialNo,
    hasWechatPrivateKey: Boolean(s.wechatPrivateKey),
    hasWechatApiV3Key: Boolean(s.wechatApiV3Key),
    hasWechatPlatformPublicKey: Boolean(s.wechatPlatformPublicKey),
    creemEnabled: s.creemEnabled,
    hasCreemApiKey: Boolean(s.creemApiKey),
    hasCreemWebhookSecret: Boolean(s.creemWebhookSecret),
    enabledPaymentMethods: getEnabledPaymentMethods(s),
  };
}

export async function updateAppSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const writes: Array<{ key: string; value: string }> = [];

  const pushStr = (key: string, val: string | undefined, keepIfEmpty = false) => {
    if (val === undefined) return;
    const trimmed = val.trim();
    if (keepIfEmpty && trimmed === '') return;
    writes.push({ key, value: trimmed });
  };
  const pushBool = (key: string, val: boolean | undefined) => {
    if (val === undefined) return;
    writes.push({ key, value: val ? 'true' : 'false' });
  };

  pushStr(SETTING_KEYS.GOOGLE_CLIENT_ID, patch.googleClientId);
  pushBool(SETTING_KEYS.ALLOW_INSTANT_PAYMENT, patch.allowInstantPayment);
  if (patch.registerBonusCredits !== undefined) {
    writes.push({
      key: SETTING_KEYS.REGISTER_BONUS_CREDITS,
      value: String(Math.max(0, Math.floor(patch.registerBonusCredits))),
    });
  }
  pushStr(SETTING_KEYS.PUBLIC_BASE_URL, patch.publicBaseUrl?.replace(/\/+$/, ''));

  pushBool(SETTING_KEYS.ALIPAY_ENABLED, patch.alipayEnabled);
  pushStr(SETTING_KEYS.ALIPAY_APP_ID, patch.alipayAppId);
  pushStr(SETTING_KEYS.ALIPAY_PRIVATE_KEY, patch.alipayPrivateKey, true);
  pushStr(SETTING_KEYS.ALIPAY_PUBLIC_KEY, patch.alipayPublicKey, true);
  pushBool(SETTING_KEYS.ALIPAY_SANDBOX, patch.alipaySandbox);

  pushBool(SETTING_KEYS.WECHAT_ENABLED, patch.wechatEnabled);
  pushStr(SETTING_KEYS.WECHAT_APP_ID, patch.wechatAppId);
  pushStr(SETTING_KEYS.WECHAT_MCH_ID, patch.wechatMchId);
  pushStr(SETTING_KEYS.WECHAT_SERIAL_NO, patch.wechatSerialNo);
  pushStr(SETTING_KEYS.WECHAT_PRIVATE_KEY, patch.wechatPrivateKey, true);
  pushStr(SETTING_KEYS.WECHAT_API_V3_KEY, patch.wechatApiV3Key, true);
  pushStr(SETTING_KEYS.WECHAT_PLATFORM_PUBLIC_KEY, patch.wechatPlatformPublicKey, true);

  pushBool(SETTING_KEYS.CREEM_ENABLED, patch.creemEnabled);
  pushStr(SETTING_KEYS.CREEM_API_KEY, patch.creemApiKey, true);
  pushStr(SETTING_KEYS.CREEM_WEBHOOK_SECRET, patch.creemWebhookSecret, true);

  if (writes.length > 0) {
    await prisma.$transaction(
      writes.map(item =>
        prisma.systemSetting.upsert({
          where: { key: item.key },
          update: { value: item.value },
          create: { key: item.key, value: item.value },
        }),
      ),
    );
  }

  return getAppSettings();
}
