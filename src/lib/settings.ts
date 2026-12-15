import { prisma } from './prisma';

export interface AppSettings {
  googleClientId: string;
  allowInstantPayment: boolean;
  registerBonusCredits: number;
}

export const SETTING_KEYS = {
  GOOGLE_CLIENT_ID: 'google_client_id',
  ALLOW_INSTANT_PAYMENT: 'allow_instant_payment',
  REGISTER_BONUS_CREDITS: 'register_bonus_credits',
} as const;

export async function getAppSettings(): Promise<AppSettings> {
  const rows = await prisma.systemSetting.findMany({
    where: { key: { in: Object.values(SETTING_KEYS) } },
  });
  const map = new Map(rows.map(r => [r.key, r.value]));

  const googleClientId = (map.get(SETTING_KEYS.GOOGLE_CLIENT_ID) ?? process.env.GOOGLE_CLIENT_ID ?? '').trim();

  const instantRaw = map.get(SETTING_KEYS.ALLOW_INSTANT_PAYMENT) ?? process.env.ALLOW_INSTANT_PAYMENT ?? 'true';
  const allowInstantPayment = instantRaw.toLowerCase() !== 'false' && instantRaw !== '0';

  const bonusRaw = map.get(SETTING_KEYS.REGISTER_BONUS_CREDITS) ?? process.env.REGISTER_BONUS_CREDITS ?? '100';
  const parsedBonus = Number.parseInt(bonusRaw, 10);
  const registerBonusCredits = Number.isFinite(parsedBonus) && parsedBonus >= 0 ? parsedBonus : 100;

  return {
    googleClientId,
    allowInstantPayment,
    registerBonusCredits,
  };
}

export async function updateAppSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const writes: Array<{ key: string; value: string }> = [];
  if (patch.googleClientId !== undefined) {
    writes.push({ key: SETTING_KEYS.GOOGLE_CLIENT_ID, value: patch.googleClientId.trim() });
  }
  if (patch.allowInstantPayment !== undefined) {
    writes.push({ key: SETTING_KEYS.ALLOW_INSTANT_PAYMENT, value: patch.allowInstantPayment ? 'true' : 'false' });
  }
  if (patch.registerBonusCredits !== undefined) {
    writes.push({
      key: SETTING_KEYS.REGISTER_BONUS_CREDITS,
      value: String(Math.max(0, Math.floor(patch.registerBonusCredits))),
    });
  }

  await prisma.$transaction(
    writes.map(item =>
      prisma.systemSetting.upsert({
        where: { key: item.key },
        update: { value: item.value },
        create: { key: item.key, value: item.value },
      }),
    ),
  );

  return getAppSettings();
}
