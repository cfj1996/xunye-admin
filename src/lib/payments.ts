import crypto from 'node:crypto';
import { LedgerType, OrderStatus } from '@prisma/client';
import { prisma } from './prisma';
import type { PaymentSettings } from './settings';

export interface PaymentCheckoutResult {
  type: 'redirect' | 'qrcode';
  /** Direct checkout URL to open in browser (Alipay / Creem / WeChat hosted QR page). */
  url: string;
  /** Raw weixin:// QR payload when using WeChat Native pay. */
  codeUrl?: string;
}

/** Formats raw base64 or escaped-newline PEM keys into valid PEM blocks for node:crypto. */
function normalizePem(raw: string, type: 'PRIVATE KEY' | 'RSA PRIVATE KEY' | 'PUBLIC KEY'): string {
  const cleaned = raw.trim().replace(/\\n/g, '\n');
  if (cleaned.includes('-----BEGIN ')) {
    return cleaned;
  }
  const body = cleaned.replace(/\s+/g, '');
  const lines = body.match(/.{1,64}/g)?.join('\n') ?? body;
  return `-----BEGIN ${type}-----\n${lines}\n-----END ${type}-----`;
}

function formatAlipayTimestamp(date = new Date()): string {
  // Alipay expects yyyy-MM-dd HH:mm:ss in Asia/Shanghai (UTC+8)
  const utc8 = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${utc8.getUTCFullYear()}-${pad(utc8.getUTCMonth() + 1)}-${pad(utc8.getUTCDate())} ${pad(
    utc8.getUTCHours(),
  )}:${pad(utc8.getUTCMinutes())}:${pad(utc8.getUTCSeconds())}`;
}

export function resolvePublicOrigin(settings: PaymentSettings, req?: Request): string {
  if (settings.publicBaseUrl) return settings.publicBaseUrl.replace(/\/+$/, '');
  if (req) {
    const proto = req.headers.get('x-forwarded-proto') || 'http';
    const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
    if (host) return `${proto}://${host}`.replace(/\/+$/, '');
  }
  return 'http://localhost:3100';
}

// ---------------------------------------------------------------------------
// Unified idempotent order fulfillment (shared by all payment webhooks)
// ---------------------------------------------------------------------------

export async function fulfillOrderByOrderNo(params: {
  orderNo: string;
  externalTradeNo?: string;
  expectedAmountCents?: number;
  channelLabel: string;
}): Promise<{ ok: true; alreadyPaid: boolean; credits: number }> {
  return prisma.$transaction(async tx => {
    const order = await tx.order.findUnique({
      where: { orderNo: params.orderNo },
      include: { package: true },
    });
    if (!order) {
      throw new Error(`ORDER_NOT_FOUND:${params.orderNo}`);
    }
    if (order.status === OrderStatus.PAID) {
      const user = await tx.user.findUnique({ where: { id: order.userId } });
      return { ok: true, alreadyPaid: true, credits: user?.credits ?? 0 };
    }
    if (order.status !== OrderStatus.PENDING) {
      throw new Error(`ORDER_NOT_PENDING:${order.status}`);
    }
    if (
      params.expectedAmountCents !== undefined &&
      Math.abs(params.expectedAmountCents - order.amountCents) > 1
    ) {
      throw new Error(`AMOUNT_MISMATCH:expected=${order.amountCents},got=${params.expectedAmountCents}`);
    }

    const updatedUser = await tx.user.update({
      where: { id: order.userId },
      data: { credits: { increment: order.credits } },
    });

    await tx.order.update({
      where: { id: order.id },
      data: {
        status: OrderStatus.PAID,
        paidAt: new Date(),
        ...(params.externalTradeNo ? { externalTradeNo: params.externalTradeNo } : {}),
      },
    });

    await tx.creditLedger.create({
      data: {
        userId: order.userId,
        type: LedgerType.PURCHASE,
        amount: order.credits,
        balanceAfter: updatedUser.credits,
        refId: order.orderNo,
        remark: `${params.channelLabel}购买「${order.package.name}」到账 +${order.credits} 积分`,
      },
    });

    return { ok: true, alreadyPaid: false, credits: updatedUser.credits };
  });
}

// ---------------------------------------------------------------------------
// 1. Alipay Official Direct (alipay.trade.page.pay, RSA2)
// ---------------------------------------------------------------------------

export function buildAlipayPagePayUrl(params: {
  settings: PaymentSettings;
  orderNo: string;
  amountCents: number;
  subject: string;
  origin: string;
}): PaymentCheckoutResult {
  const gateway = params.settings.alipaySandbox
    ? 'https://openapi-sandbox.dl.alipaydev.com/gateway.do'
    : 'https://openapi.alipay.com/gateway.do';

  const bizContent = JSON.stringify({
    out_trade_no: params.orderNo,
    product_code: 'FAST_INSTANT_TRADE_PAY',
    total_amount: (params.amountCents / 100).toFixed(2),
    subject: params.subject,
  });

  const queryParams: Record<string, string> = {
    app_id: params.settings.alipayAppId,
    method: 'alipay.trade.page.pay',
    format: 'JSON',
    charset: 'utf-8',
    sign_type: 'RSA2',
    timestamp: formatAlipayTimestamp(),
    version: '1.0',
    notify_url: `${params.origin}/api/webhooks/alipay`,
    return_url: `${params.origin}/pay/success?orderNo=${encodeURIComponent(params.orderNo)}`,
    biz_content: bizContent,
  };

  const signContent = Object.keys(queryParams)
    .sort()
    .map(k => `${k}=${queryParams[k]}`)
    .join('&');

  const privateKey = normalizePem(params.settings.alipayPrivateKey, 'PRIVATE KEY');
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signContent, 'utf8');
  const sign = signer.sign(privateKey, 'base64');

  const url = new URL(gateway);
  for (const [k, v] of Object.entries(queryParams)) {
    url.searchParams.set(k, v);
  }
  url.searchParams.set('sign', sign);

  return { type: 'redirect', url: url.toString() };
}

export function verifyAlipayNotify(params: Record<string, string>, alipayPublicKeyRaw: string): boolean {
  const sign = params.sign;
  if (!sign || !alipayPublicKeyRaw) return false;

  const signContent = Object.keys(params)
    .filter(k => k !== 'sign' && k !== 'sign_type' && params[k] !== undefined && params[k] !== '')
    .sort()
    .map(k => `${k}=${params[k]}`)
    .join('&');

  const publicKey = normalizePem(alipayPublicKeyRaw, 'PUBLIC KEY');
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(signContent, 'utf8');
  return verifier.verify(publicKey, sign, 'base64');
}

// ---------------------------------------------------------------------------
// 2. WeChat Pay V3 Native QR (/v3/pay/transactions/native)
// ---------------------------------------------------------------------------

export async function createWechatNativeOrder(params: {
  settings: PaymentSettings;
  orderNo: string;
  amountCents: number;
  description: string;
  origin: string;
}): Promise<PaymentCheckoutResult> {
  const path = '/v3/pay/transactions/native';
  const bodyObj = {
    appid: params.settings.wechatAppId,
    mchid: params.settings.wechatMchId,
    description: params.description.slice(0, 120),
    out_trade_no: params.orderNo,
    notify_url: `${params.origin}/api/webhooks/wechat`,
    amount: {
      total: params.amountCents,
      currency: 'CNY',
    },
  };
  const body = JSON.stringify(bodyObj);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonceStr = crypto.randomBytes(16).toString('hex');

  const signMessage = `POST\n${path}\n${timestamp}\n${nonceStr}\n${body}\n`;
  const privateKey = normalizePem(params.settings.wechatPrivateKey, 'PRIVATE KEY');
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signMessage, 'utf8');
  const signature = signer.sign(privateKey, 'base64');

  const authorization =
    `WECHATPAY2-SHA256-RSA2048 mchid="${params.settings.wechatMchId}",` +
    `nonce_str="${nonceStr}",signature="${signature}",` +
    `timestamp="${timestamp}",serial_no="${params.settings.wechatSerialNo}"`;

  const res = await fetch(`https://api.mch.weixin.qq.com${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: authorization,
      'User-Agent': 'XunyeAdmin/1.0',
    },
    body,
  });

  const json = (await res.json().catch(() => ({}))) as { code_url?: string; message?: string; code?: string };
  if (!res.ok || !json.code_url) {
    throw new Error(`微信下单失败：${json.message || json.code || `HTTP ${res.status}`}`);
  }

  return {
    type: 'qrcode',
    codeUrl: json.code_url,
    url: `${params.origin}/pay/wechat/${encodeURIComponent(params.orderNo)}`,
  };
}

export interface WechatNotifyResource {
  out_trade_no: string;
  transaction_id: string;
  trade_state: string;
  amount?: { total?: number };
}

export function verifyAndDecryptWechatNotify(params: {
  rawBody: string;
  timestamp: string;
  nonce: string;
  signature: string;
  apiV3Key: string;
  platformPublicKey?: string;
}): WechatNotifyResource {
  if (params.platformPublicKey?.trim()) {
    const message = `${params.timestamp}\n${params.nonce}\n${params.rawBody}\n`;
    const publicKey = normalizePem(params.platformPublicKey, 'PUBLIC KEY');
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(message, 'utf8');
    const ok = verifier.verify(publicKey, params.signature, 'base64');
    if (!ok) {
      throw new Error('WECHAT_SIGNATURE_INVALID');
    }
  }

  const envelope = JSON.parse(params.rawBody) as {
    event_type?: string;
    resource?: {
      ciphertext: string;
      associated_data?: string;
      nonce: string;
    };
  };

  if (!envelope.resource?.ciphertext || !envelope.resource.nonce) {
    throw new Error('WECHAT_RESOURCE_MISSING');
  }

  const key = Buffer.from(params.apiV3Key, 'utf8');
  if (key.length !== 32) {
    throw new Error('WECHAT_APIV3_KEY_MUST_BE_32_BYTES');
  }

  const cipherBuf = Buffer.from(envelope.resource.ciphertext, 'base64');
  const authTag = cipherBuf.subarray(cipherBuf.length - 16);
  const encrypted = cipherBuf.subarray(0, cipherBuf.length - 16);

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(envelope.resource.nonce, 'utf8'));
  if (envelope.resource.associated_data) {
    decipher.setAAD(Buffer.from(envelope.resource.associated_data, 'utf8'));
  }
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  return JSON.parse(decrypted) as WechatNotifyResource;
}

// ---------------------------------------------------------------------------
// 3. Creem (Global Cards + Alipay, Merchant of Record)
// ---------------------------------------------------------------------------

export async function createCreemCheckout(params: {
  settings: PaymentSettings;
  orderNo: string;
  userId: string;
  userEmail: string;
  packageId: string;
  creemProductId: string;
  origin: string;
}): Promise<PaymentCheckoutResult> {
  if (!params.creemProductId.trim()) {
    throw new Error('该套餐尚未在后台配置 Creem Product ID，请先到「订单与套餐」编辑套餐绑定 Creem 商品 ID');
  }

  const isTest = params.settings.creemApiKey.startsWith('creem_test_');
  const apiBase = isTest ? 'https://test-api.creem.io' : 'https://api.creem.io';

  const res = await fetch(`${apiBase}/v1/checkouts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': params.settings.creemApiKey,
    },
    body: JSON.stringify({
      product_id: params.creemProductId.trim(),
      request_id: params.orderNo,
      success_url: `${params.origin}/pay/success?orderNo=${encodeURIComponent(params.orderNo)}`,
      customer: { email: params.userEmail },
      metadata: {
        orderNo: params.orderNo,
        userId: params.userId,
        packageId: params.packageId,
      },
    }),
  });

  const json = (await res.json().catch(() => ({}))) as { checkout_url?: string; message?: string };
  if (!res.ok || !json.checkout_url) {
    throw new Error(`Creem 创建收银台失败：${json.message || `HTTP ${res.status}`}`);
  }

  return { type: 'redirect', url: json.checkout_url };
}

export function verifyCreemWebhook(rawBody: string, signatureHeader: string, secret: string): boolean {
  if (!signatureHeader || !secret) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  const got = signatureHeader.trim().toLowerCase();
  if (expected.length !== got.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(got, 'utf8'));
}
