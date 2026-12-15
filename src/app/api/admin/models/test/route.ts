import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin-auth';
import { resolveUpstreamBaseUrl } from '@/lib/model-providers';
import { prisma } from '@/lib/prisma';

const testSchema = z.object({
  id: z.string().min(1),
});

export async function POST(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const parsed = testSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: '缺少模型 ID' }, { status: 400 });
  }

  const model = await prisma.modelConfig.findUnique({ where: { id: parsed.data.id } });
  if (!model) {
    return NextResponse.json({ error: '模型不存在' }, { status: 404 });
  }

  const apiKey = model.apiKey.trim();
  const baseUrl = resolveUpstreamBaseUrl(model.provider, model.baseUrl);
  if (!baseUrl) {
    return NextResponse.json({ ok: false, error: '未配置 Base URL' }, { status: 400 });
  }
  if (!apiKey && model.provider !== 'openai-compatible') {
    return NextResponse.json({ ok: false, error: '未配置服务端 API Key' }, { status: 400 });
  }

  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);

  try {
    let url = `${baseUrl}/chat/completions`;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    let body: Record<string, unknown> = {
      model: model.modelId,
      messages: [{ role: 'user', content: 'Hi' }],
      max_tokens: 8,
    };

    if (model.provider === 'anthropic') {
      url = `${baseUrl}/messages`;
      headers['x-api-key'] = apiKey;
      headers['anthropic-version'] = '2023-06-01';
      body = {
        model: model.modelId,
        max_tokens: 8,
        messages: [{ role: 'user', content: 'Hi' }],
      };
    } else if (model.provider === 'gemini') {
      url = `${baseUrl}/models/${encodeURIComponent(model.modelId)}:generateContent`;
      headers['x-goog-api-key'] = apiKey;
      body = {
        contents: [{ parts: [{ text: 'Hi' }] }],
        generationConfig: { maxOutputTokens: 8 },
      };
    } else {
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
    }

    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: 'no-store',
    });

    const latencyMs = Date.now() - startedAt;
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { error?: { message?: string } | string; message?: string };
      const detail =
        (typeof json.error === 'object' && json.error?.message) ||
        (typeof json.error === 'string' && json.error) ||
        json.message ||
        `HTTP ${res.status}`;
      return NextResponse.json({ ok: false, latencyMs, error: detail }, { status: 200 });
    }

    return NextResponse.json({ ok: true, latencyMs });
  } catch (err) {
    const message =
      err instanceof Error && err.name === 'AbortError'
        ? '请求超时（20 秒）'
        : err instanceof Error
          ? err.message
          : '网络错误';
    return NextResponse.json({ ok: false, error: message }, { status: 200 });
  } finally {
    clearTimeout(timer);
  }
}
