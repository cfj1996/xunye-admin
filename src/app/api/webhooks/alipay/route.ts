import { NextResponse } from 'next/server';
import { fulfillOrderByOrderNo, verifyAlipayNotify } from '@/lib/payments';
import { getAppSettings } from '@/lib/settings';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const searchParams = new URLSearchParams(rawBody);
    const params: Record<string, string> = {};
    for (const [k, v] of searchParams.entries()) {
      params[k] = v;
    }

    const settings = await getAppSettings();
    if (!settings.alipayPublicKey) {
      return new NextResponse('fail', { status: 500 });
    }

    const valid = verifyAlipayNotify(params, settings.alipayPublicKey);
    if (!valid) {
      console.warn('[webhook/alipay] signature verification failed');
      return new NextResponse('fail', { status: 400 });
    }

    if (params.app_id && settings.alipayAppId && params.app_id !== settings.alipayAppId) {
      console.warn('[webhook/alipay] app_id mismatch');
      return new NextResponse('fail', { status: 400 });
    }

    const tradeStatus = params.trade_status;
    if (tradeStatus !== 'TRADE_SUCCESS' && tradeStatus !== 'TRADE_FINISHED') {
      return new NextResponse('success', { status: 200 });
    }

    const orderNo = params.out_trade_no;
    const tradeNo = params.trade_no || '';
    const totalAmountYuan = Number.parseFloat(params.total_amount || '0');
    const expectedAmountCents = Number.isFinite(totalAmountYuan) ? Math.round(totalAmountYuan * 100) : undefined;

    if (!orderNo) {
      return new NextResponse('fail', { status: 400 });
    }

    await fulfillOrderByOrderNo({
      orderNo,
      externalTradeNo: tradeNo,
      expectedAmountCents,
      channelLabel: '支付宝',
    });

    return new NextResponse('success', { status: 200 });
  } catch (err) {
    console.error('[webhook/alipay] error:', err);
    return new NextResponse('fail', { status: 500 });
  }
}
