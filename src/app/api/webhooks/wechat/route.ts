import { NextResponse } from 'next/server';
import { fulfillOrderByOrderNo, verifyAndDecryptWechatNotify } from '@/lib/payments';
import { getAppSettings } from '@/lib/settings';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const settings = await getAppSettings();

    if (!settings.wechatApiV3Key) {
      return NextResponse.json({ code: 'FAIL', message: '未配置微信 APIv3 密钥' }, { status: 500 });
    }

    const timestamp = req.headers.get('wechatpay-timestamp') || '';
    const nonce = req.headers.get('wechatpay-nonce') || '';
    const signature = req.headers.get('wechatpay-signature') || '';

    const resource = verifyAndDecryptWechatNotify({
      rawBody,
      timestamp,
      nonce,
      signature,
      apiV3Key: settings.wechatApiV3Key,
      platformPublicKey: settings.wechatPlatformPublicKey,
    });

    if (resource.trade_state !== 'SUCCESS') {
      return NextResponse.json({ code: 'SUCCESS', message: '成功' });
    }

    await fulfillOrderByOrderNo({
      orderNo: resource.out_trade_no,
      externalTradeNo: resource.transaction_id,
      expectedAmountCents: resource.amount?.total,
      channelLabel: '微信支付',
    });

    return NextResponse.json({ code: 'SUCCESS', message: '成功' });
  } catch (err) {
    console.error('[webhook/wechat] error:', err);
    return NextResponse.json({ code: 'FAIL', message: '回调处理失败' }, { status: 400 });
  }
}
