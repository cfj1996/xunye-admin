import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin-auth';
import { resolveUpstreamBaseUrl } from '@/lib/model-providers';
import { prisma } from '@/lib/prisma';

const discoverSchema = z.object({
  provider: z.string().min(1).max(40),
  baseUrl: z.string().max(300).optional(),
  apiKey: z.string().max(500).optional(),
  reuseModelId: z.string().optional(),
});

export interface DiscoveredModel {
  id: string;
  name: string;
  ownedBy?: string;
}

function friendlyModelLabel(id: string): string {
  const cleaned = id.includes('/') ? id.split('/').pop() || id : id;
  return cleaned;
}

export async function POST(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const parsed = discoverSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: '参数不正确' }, { status: 400 });
  }

  let apiKey = (parsed.data.apiKey ?? '').trim();
  let customBaseUrl = (parsed.data.baseUrl ?? '').trim();

  if (!apiKey && parsed.data.reuseModelId) {
    const existing = await prisma.modelConfig.findUnique({ where: { id: parsed.data.reuseModelId } });
    if (existing) {
      apiKey = existing.apiKey.trim();
      if (!customBaseUrl) customBaseUrl = existing.baseUrl.trim();
    }
  }

  const provider = parsed.data.provider;
  const baseUrl = resolveUpstreamBaseUrl(provider, customBaseUrl);
  if (!baseUrl) {
    return NextResponse.json({ error: '请先填写服务商接口地址 Base URL' }, { status: 400 });
  }
  if (!apiKey && provider !== 'openai-compatible') {
    return NextResponse.json({ error: '请先填写 API Key 再拉取模型列表' }, { status: 400 });
  }

  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    let url = `${baseUrl}/models`;
    const headers: Record<string, string> = { Accept: 'application/json' };

    if (provider === 'anthropic') {
      headers['x-api-key'] = apiKey;
      headers['anthropic-version'] = '2023-06-01';
    } else if (provider === 'gemini') {
      headers['x-goog-api-key'] = apiKey;
      url = `${baseUrl}/models?pageSize=200`;
    } else if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    const res = await fetch(url, {
      method: 'GET',
      headers,
      signal: controller.signal,
      cache: 'no-store',
    });

    const latencyMs = Date.now() - startedAt;
    const rawText = await res.text();
    let json: Record<string, unknown> = {};
    try {
      json = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      // Non-JSON response
    }

    if (!res.ok) {
      const errObj = json.error as { message?: string } | string | undefined;
      const detail =
        (typeof errObj === 'object' && errObj?.message) ||
        (typeof errObj === 'string' && errObj) ||
        (typeof json.message === 'string' && json.message) ||
        `HTTP ${res.status}`;
      const hint =
        res.status === 401 || res.status === 403
          ? `API Key 鉴权失败（${detail}）`
          : res.status === 404
            ? `该接口未提供 /models 列表端点（${detail}），可直接手动填写模型 ID 添加`
            : `获取模型列表失败：${detail}`;
      return NextResponse.json({ error: hint, status: res.status, latencyMs }, { status: 502 });
    }

    const discovered: DiscoveredModel[] = [];
    const seen = new Set<string>();

    if (provider === 'gemini' && Array.isArray(json.models)) {
      for (const item of json.models as Array<{
        name?: string;
        displayName?: string;
        supportedGenerationMethods?: string[];
      }>) {
        const methods = item.supportedGenerationMethods ?? [];
        if (methods.length > 0 && !methods.includes('generateContent')) continue;
        const id = (item.name ?? '').replace(/^models\//, '').trim();
        if (!id || seen.has(id)) continue;
        seen.add(id);
        discovered.push({
          id,
          name: item.displayName?.trim() || friendlyModelLabel(id),
          ownedBy: 'google',
        });
      }
    } else if (Array.isArray(json.data)) {
      for (const item of json.data as Array<{
        id?: string;
        display_name?: string;
        name?: string;
        owned_by?: string;
      }>) {
        const id = (item.id ?? '').trim();
        if (!id || seen.has(id)) continue;
        seen.add(id);
        discovered.push({
          id,
          name: (item.display_name || item.name || friendlyModelLabel(id)).trim(),
          ownedBy: item.owned_by,
        });
      }
    } else if (Array.isArray(json.models)) {
      for (const item of json.models as Array<{ id?: string; name?: string; model?: string }>) {
        const id = (item.id || item.model || item.name || '').trim();
        if (!id || seen.has(id)) continue;
        seen.add(id);
        discovered.push({ id, name: (item.name || friendlyModelLabel(id)).trim() });
      }
    }

    discovered.sort((a, b) => a.id.localeCompare(b.id));

    return NextResponse.json({
      ok: true,
      latencyMs,
      total: discovered.length,
      models: discovered,
    });
  } catch (err) {
    const message =
      err instanceof Error && err.name === 'AbortError'
        ? '连接上游超时（15 秒），请检查 Base URL 或网络代理'
        : `无法连接上游服务商：${err instanceof Error ? err.message : '网络异常'}`;
    return NextResponse.json({ error: message }, { status: 502 });
  } finally {
    clearTimeout(timer);
  }
}
