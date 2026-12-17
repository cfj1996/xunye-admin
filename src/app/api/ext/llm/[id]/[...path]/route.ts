import { NextResponse } from 'next/server';
import { LedgerType } from '@prisma/client';
import { authenticateExtUser } from '@/lib/ext-auth';
import { resolveUpstreamBaseUrl } from '@/lib/model-providers';
import { prisma } from '@/lib/prisma';
import { calculateTokenCredits, extractTokenUsage, injectStreamUsageOption } from '@/lib/token-billing';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  'Access-Control-Allow-Headers':
    'Content-Type, Authorization, x-api-key, x-goog-api-key, anthropic-version, anthropic-beta, anthropic-dangerous-direct-browser-access',
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

function isBillableInferenceRequest(method: string, subPath: string): boolean {
  if (method !== 'POST') return false;
  return /(chat\/completions|responses|messages|generateContent|streamGenerateContent)/i.test(subPath);
}

async function settleTokenBilling(
  userId: string,
  model: {
    id: string;
    name: string;
    modelId: string;
    provider: string;
    creditCost: number;
    inputPricePer1M: number;
    outputPricePer1M: number;
    markupMultiplier: number;
  },
  rawResponseText: string,
): Promise<void> {
  try {
    const usage = extractTokenUsage(rawResponseText);
    const cost = calculateTokenCredits(usage, {
      inputPricePer1M: model.inputPricePer1M,
      outputPricePer1M: model.outputPricePer1M,
      markupMultiplier: model.markupMultiplier,
      minCredits: model.creditCost,
    });
    if (cost <= 0) return;

    await prisma.$transaction(async tx => {
      const fresh = await tx.user.findUnique({ where: { id: userId }, select: { credits: true } });
      if (!fresh) return;
      const deducted = Math.min(fresh.credits, cost);
      const balanceAfter = Math.max(0, fresh.credits - cost);
      await tx.user.update({ where: { id: userId }, data: { credits: balanceAfter } });
      const tokenSummary = usage
        ? `（输入 ${usage.inputTokens.toLocaleString()} / 输出 ${usage.outputTokens.toLocaleString()} tokens · ${model.markupMultiplier}x）`
        : '（保底计费）';
      await tx.creditLedger.create({
        data: {
          userId,
          type: LedgerType.CONSUME,
          amount: -deducted,
          balanceAfter,
          action: 'AI_CHAT',
          modelConfigId: model.id,
          modelName: model.name,
          modelId: model.modelId,
          provider: model.provider,
          inputTokens: usage?.inputTokens ?? null,
          outputTokens: usage?.outputTokens ?? null,
          remark: `模型「${model.name}」${tokenSummary}消耗 ${deducted} 积分`,
        },
      });
    });
  } catch (err) {
    console.error('[llm-proxy] token billing settlement failed:', err);
  }
}

async function consumeStreamForBilling(
  stream: ReadableStream<Uint8Array>,
  userId: string,
  model: Parameters<typeof settleTokenBilling>[1],
): Promise<void> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      text += decoder.decode(value, { stream: true });
      // Keep tail bounded while preserving start (Anthropic message_start) and end (usage chunks)
      if (text.length > 200_000) {
        text = `${text.slice(0, 8_000)}\n${text.slice(-120_000)}`;
      }
    }
    text += decoder.decode();
    await settleTokenBilling(userId, model, text);
  } catch {
    // Client aborted or stream errored; settle whatever usage arrived if any
    if (text) await settleTokenBilling(userId, model, text);
  }
}

async function handleProxy(req: Request, context: { params: Promise<{ id: string; path: string[] }> }) {
  const auth = await authenticateExtUser(req);
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status, headers: CORS_HEADERS });
  }

  const { id, path } = await context.params;
  const subPath = path.join('/');
  const model = await prisma.modelConfig.findFirst({ where: { id, enabled: true } });
  if (!model) {
    return NextResponse.json({ error: '所选云端模型不存在或已停用' }, { status: 404, headers: CORS_HEADERS });
  }

  const billable = isBillableInferenceRequest(req.method, subPath);
  if (billable && auth.user.credits <= 0) {
    return NextResponse.json(
      {
        error: '积分不足（当前剩余 0 积分），请先前往「设置 → 我的积分」每日签到或购买积分套餐。',
        code: 'INSUFFICIENT_CREDITS',
      },
      { status: 402, headers: CORS_HEADERS },
    );
  }

  const upstreamApiKey = model.apiKey.trim();
  if (!upstreamApiKey) {
    return NextResponse.json(
      { error: `管理员尚未给模型「${model.name}」配置 API Key` },
      { status: 503, headers: CORS_HEADERS },
    );
  }

  const baseUrl = resolveUpstreamBaseUrl(model.provider, model.baseUrl);
  if (!baseUrl) {
    return NextResponse.json(
      { error: `模型「${model.name}」未配置接口地址 Base URL` },
      { status: 503, headers: CORS_HEADERS },
    );
  }

  const incomingUrl = new URL(req.url);
  const query = new URLSearchParams(incomingUrl.searchParams);
  // Never leak the extension user's token in upstream query strings
  query.delete('key');
  const queryString = query.toString();
  const targetUrl = `${baseUrl}/${subPath}${queryString ? `?${queryString}` : ''}`;

  const headers = new Headers();
  const contentType = req.headers.get('content-type');
  if (contentType) headers.set('content-type', contentType);
  const accept = req.headers.get('accept');
  if (accept) headers.set('accept', accept);

  if (model.provider === 'anthropic') {
    headers.set('x-api-key', upstreamApiKey);
    headers.set('anthropic-version', req.headers.get('anthropic-version') || '2023-06-01');
    const beta = req.headers.get('anthropic-beta');
    if (beta) headers.set('anthropic-beta', beta);
  } else if (model.provider === 'gemini') {
    headers.set('x-goog-api-key', upstreamApiKey);
  } else {
    headers.set('authorization', `Bearer ${upstreamApiKey}`);
  }

  const rawBody = req.method === 'GET' || req.method === 'HEAD' ? undefined : await req.arrayBuffer();
  const body = billable ? injectStreamUsageOption(rawBody, subPath, model.provider) : rawBody;

  try {
    const upstreamRes = await fetch(targetUrl, {
      method: req.method,
      headers,
      body,
      cache: 'no-store',
    });

    const responseHeaders = new Headers(CORS_HEADERS);
    const upstreamType = upstreamRes.headers.get('content-type');
    if (upstreamType) responseHeaders.set('content-type', upstreamType);
    const cacheControl = upstreamRes.headers.get('cache-control');
    if (cacheControl) responseHeaders.set('cache-control', cacheControl);

    // Only bill when upstream succeeds (2xx) and this is a billable inference call.
    if (billable && upstreamRes.ok && upstreamRes.body) {
      const [forClient, forBilling] = upstreamRes.body.tee();
      void consumeStreamForBilling(forBilling, auth.user.id, model);
      return new Response(forClient, {
        status: upstreamRes.status,
        statusText: upstreamRes.statusText,
        headers: responseHeaders,
      });
    }

    return new Response(upstreamRes.body, {
      status: upstreamRes.status,
      statusText: upstreamRes.statusText,
      headers: responseHeaders,
    });
  } catch (err) {
    return NextResponse.json(
      { error: `连接上游模型服务失败：${err instanceof Error ? err.message : '网络错误'}` },
      { status: 502, headers: CORS_HEADERS },
    );
  }
}

export async function POST(req: Request, context: { params: Promise<{ id: string; path: string[] }> }) {
  return handleProxy(req, context);
}

export async function GET(req: Request, context: { params: Promise<{ id: string; path: string[] }> }) {
  return handleProxy(req, context);
}
