import { NextResponse } from 'next/server';
import { fulfillOrderByOrderNo, verifyCreemWebhook } from '@/lib/payments';
import { getAppSettings } from '@/lib/settings';

export const runtime = 'nodejs';

interface CreemWebhookEvent {
  eventType?: string;
  object?: {
    id?: string;
    request_id?: string;
    metadata?: Record<string, unknown>;
    order?: {
      id?: string;
      status?: string;
    };
  };
}

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get('creem-signature') || '';
    const settings = await getAppSettings();

    if (!settings.creemWebhookSecret) {
      return NextResponse.json({ error: 'Creem webhook secret not configured' }, { status: 500 });
    }

    if (!verifyCreemWebhook(rawBody, signature, settings.creemWebhookSecret)) {
      console.warn('[webhook/creem] invalid signature');
      return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
    }

    const event = JSON.parse(rawBody) as CreemWebhookEvent;
    if (event.eventType !== 'checkout.completed') {
      return NextResponse.json({ received: true, ignored: true });
    }

    const metaOrderNo =
      typeof event.object?.metadata?.orderNo === 'string' ? event.object.metadata.orderNo : '';
    const orderNo = metaOrderNo || event.object?.request_id || '';
    if (!orderNo) {
      return NextResponse.json({ error: 'Missing orderNo in Creem webhook' }, { status: 400 });
    }

    const externalTradeNo = event.object?.order?.id || event.object?.id || '';

    await fulfillOrderByOrderNo({
      orderNo,
      externalTradeNo,
      channelLabel: 'Creem',
    });

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error('[webhook/creem] error:', err);
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}
