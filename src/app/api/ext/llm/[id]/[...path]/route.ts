import { NextResponse } from 'next/server';
import { authenticateExtUser } from '@/lib/ext-auth';
import { resolveUpstreamBaseUrl } from '@/lib/model-providers';
import { prisma } from '@/lib/prisma';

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

async function handleProxy(req: Request, context: { params: Promise<{ id: string; path: string[] }> }) {
  const auth = await authenticateExtUser(req);
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status, headers: CORS_HEADERS });
  }

  const { id, path } = await context.params;
  const model = await prisma.modelConfig.findFirst({ where: { id, enabled: true } });
  if (!model) {
    return NextResponse.json({ error: '所选云端模型不存在或已停用' }, { status: 404, headers: CORS_HEADERS });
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
  const subPath = path.join('/');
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

  const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : await req.arrayBuffer();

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
