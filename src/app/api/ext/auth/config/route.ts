import { NextResponse } from 'next/server';
import { getAppSettings } from '@/lib/settings';

export async function GET() {
  const settings = await getAppSettings();
  return NextResponse.json({
    googleClientId: settings.googleClientId,
    googleEnabled: settings.googleClientId.length > 0,
    allowInstantPayment: settings.allowInstantPayment,
    registerBonusCredits: settings.registerBonusCredits,
  });
}
