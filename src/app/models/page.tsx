'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { PROVIDER_MAP, PROVIDER_PRESETS, type ProviderPreset } from '@/lib/model-providers';

interface ModelRow {
  id: string;
  name: string;
  provider: string;
  modelId: string;
  baseUrl: string;
  apiKey: string;
  hasApiKey: boolean;
  creditCost: number;
  inputPricePer1M: number;
  outputPricePer1M: number;
  markupMultiplier: number;
  enabled: boolean;
  isDefault: boolean;
}

interface DiscoveredModel {
  id: string;
  name: string;
  ownedBy?: string;
}

interface TestResult {
  ok: boolean;
  latencyMs?: number;
  error?: string;
}

export default function ModelsPage() {
  const [models, setModels] = useState<ModelRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<string>('deepseek');
  const [allSearch, setAllSearch] = useState('');

  // Provider config state
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [baseUrl, setBaseUrl] = useState(PROVIDER_PRESETS[0].defaultBaseUrl);
  const [defaultCost, setDefaultCost] = useState('5');

  // Discovery state
  const [discovering, setDiscovering] = useState(false);
  const [discovered, setDiscovered] = useState<DiscoveredModel[]>([]);
  const [discoverMeta, setDiscoverMeta] = useState<{ latencyMs?: number; total?: number } | null>(null);
  const [discoverError, setDiscoverError] = useState('');
  const [discoverQuery, setDiscoverQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [batchAdding, setBatchAdding] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  // Manual quick-add state
  const [manualName, setManualName] = useState('');
  const [manualModelId, setManualModelId] = useState('');
  const [manualCost, setManualCost] = useState('5');

  // Test & Edit state
  const [testingIds, setTestingIds] = useState<Set<string>>(new Set());
  const [testResults, setTestResults] = useState<Record<string, TestResult>>({});
  const [editing, setEditing] = useState<ModelRow | null>(null);
  const [editApiKey, setEditApiKey] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/models');
      const json = await res.json();
      setModels(json.models ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const activePreset: ProviderPreset | null = activeTab === 'all' ? null : (PROVIDER_MAP.get(activeTab) ?? null);

  const countByProvider = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of models) {
      map.set(m.provider, (map.get(m.provider) ?? 0) + 1);
    }
    return map;
  }, [models]);

  const providerModels = useMemo(() => {
    if (activeTab === 'all') return models;
    return models.filter(m => m.provider === activeTab);
  }, [activeTab, models]);

  const donorModel = useMemo(
    () => providerModels.find(m => m.hasApiKey) ?? null,
    [providerModels],
  );

  // Reset form defaults when switching provider tab
  const selectTab = (tabId: string) => {
    setActiveTab(tabId);
    setDiscovered([]);
    setDiscoverMeta(null);
    setDiscoverError('');
    setDiscoverQuery('');
    setSelectedIds(new Set());
    setFeedback(null);
    setApiKey('');
    setShowKey(false);
    setManualName('');
    setManualModelId('');

    if (tabId !== 'all') {
      const preset = PROVIDER_MAP.get(tabId);
      const existingBase = models.find(m => m.provider === tabId && m.baseUrl.trim())?.baseUrl;
      setBaseUrl(existingBase || preset?.defaultBaseUrl || '');
    }
  };

  const addedModelIds = useMemo(() => new Set(providerModels.map(m => m.modelId)), [providerModels]);

  const filteredDiscovered = useMemo(() => {
    const q = discoverQuery.trim().toLowerCase();
    if (!q) return discovered;
    return discovered.filter(m => m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q));
  }, [discovered, discoverQuery]);

  const filteredAllModels = useMemo(() => {
    const q = allSearch.trim().toLowerCase();
    if (!q) return models;
    return models.filter(
      m =>
        m.name.toLowerCase().includes(q) ||
        m.modelId.toLowerCase().includes(q) ||
        m.provider.toLowerCase().includes(q),
    );
  }, [allSearch, models]);

  const discoverModels = async () => {
    if (!activePreset) return;
    setDiscovering(true);
    setDiscoverError('');
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/models/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: activePreset.id,
          baseUrl: baseUrl.trim(),
          apiKey: apiKey.trim(),
          ...(!apiKey.trim() && donorModel ? { reuseModelId: donorModel.id } : {}),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        latencyMs?: number;
        total?: number;
        models?: DiscoveredModel[];
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setDiscoverError(json.error || '拉取模型列表失败');
        setDiscovered([]);
        setDiscoverMeta(null);
        return;
      }
      setDiscovered(json.models ?? []);
      setDiscoverMeta({ latencyMs: json.latencyMs, total: json.total ?? json.models?.length ?? 0 });
      setSelectedIds(new Set());
      if ((json.models?.length ?? 0) === 0) {
        setDiscoverError('接口已连通，但未返回任何模型，可在下方手动填写模型 ID 添加。');
      }
    } catch {
      setDiscoverError('请求失败，请检查网络连接');
    } finally {
      setDiscovering(false);
    }
  };

  const addDiscoveredModels = async (items: DiscoveredModel[]) => {
    if (!activePreset || items.length === 0) return;
    const cost = Math.max(0, Number(defaultCost) || 0);
    setBatchAdding(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/models/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: activePreset.id,
          baseUrl: baseUrl.trim(),
          apiKey: apiKey.trim(),
          ...(!apiKey.trim() && donorModel ? { reuseModelId: donorModel.id } : {}),
          models: items.map(item => ({
            name: item.name || item.id,
            modelId: item.id,
            creditCost: cost,
          })),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { count?: number; error?: string };
      if (!res.ok) {
        setFeedback({ tone: 'error', text: json.error || '添加失败' });
        return;
      }
      setSelectedIds(prev => {
        const next = new Set(prev);
        for (const it of items) next.delete(it.id);
        return next;
      });
      setFeedback({ tone: 'ok', text: `已成功添加 ${json.count ?? items.length} 个模型，扩展端刷新即可使用。` });
      await load();
    } finally {
      setBatchAdding(false);
    }
  };

  const syncProviderKey = async () => {
    if (!activePreset) return;
    if (!apiKey.trim() && !baseUrl.trim()) return;
    setFeedback(null);
    const res = await fetch('/api/admin/models/batch', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: activePreset.id,
        baseUrl: baseUrl.trim(),
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { updatedCount?: number; error?: string };
    if (!res.ok) {
      setFeedback({ tone: 'error', text: json.error || '更新失败' });
      return;
    }
    setFeedback({ tone: 'ok', text: `已同步更新该服务商下 ${json.updatedCount ?? 0} 个模型的连接配置。` });
    await load();
  };

  const manualAddModel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePreset || !manualModelId.trim()) return;
    setBatchAdding(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/models/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: activePreset.id,
          baseUrl: baseUrl.trim(),
          apiKey: apiKey.trim(),
          ...(!apiKey.trim() && donorModel ? { reuseModelId: donorModel.id } : {}),
          models: [
            {
              name: manualName.trim() || manualModelId.trim(),
              modelId: manualModelId.trim(),
              creditCost: Math.max(0, Number(manualCost) || 0),
            },
          ],
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { count?: number; error?: string };
      if (!res.ok) {
        setFeedback({ tone: 'error', text: json.error || '添加失败' });
        return;
      }
      if (json.count === 0) {
        setFeedback({ tone: 'error', text: '该模型 ID 已存在于当前服务商中。' });
      } else {
        setManualName('');
        setManualModelId('');
        setFeedback({ tone: 'ok', text: '模型已添加。' });
        await load();
      }
    } finally {
      setBatchAdding(false);
    }
  };

  const patchModel = async (id: string, patch: Record<string, unknown>) => {
    await fetch(`/api/admin/models/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    await load();
  };

  const removeModel = async (id: string) => {
    if (!window.confirm('确认删除该模型配置？')) return;
    await fetch(`/api/admin/models/${id}`, { method: 'DELETE' });
    await load();
  };

  const testModel = async (id: string) => {
    setTestingIds(prev => new Set(prev).add(id));
    try {
      const res = await fetch('/api/admin/models/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      const json = (await res.json().catch(() => ({ ok: false, error: '测试失败' }))) as TestResult;
      setTestResults(prev => ({ ...prev, [id]: json }));
    } catch {
      setTestResults(prev => ({ ...prev, [id]: { ok: false, error: '网络错误' } }));
    } finally {
      setTestingIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    await patchModel(editing.id, {
      name: editing.name.trim(),
      provider: editing.provider,
      modelId: editing.modelId.trim(),
      baseUrl: editing.baseUrl.trim(),
      creditCost: Math.max(0, Number(editing.creditCost) || 0),
      inputPricePer1M: Math.max(0, Number(editing.inputPricePer1M) || 0),
      outputPricePer1M: Math.max(0, Number(editing.outputPricePer1M) || 0),
      markupMultiplier: Math.max(0.1, Number(editing.markupMultiplier) || 2),
      ...(editApiKey.trim() ? { apiKey: editApiKey.trim() } : {}),
    });
    setEditing(null);
    setEditApiKey('');
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectableFiltered = filteredDiscovered.filter(m => !addedModelIds.has(m.id));

  const renderModelList = (rows: ModelRow[], showProviderBadge: boolean) => {
    if (loading) {
      return <div className="py-10 text-center text-sm text-slate-400">正在加载模型配置…</div>;
    }
    if (rows.length === 0) {
      return (
        <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-400">
          {showProviderBadge
            ? '暂未添加任何模型，请在左侧选择一个服务商，填写 API Key 并获取模型列表'
            : '当前服务商下暂无已添加模型，填写上方 API Key 后点击「获取模型列表」即可勾选添加'}
        </div>
      );
    }

    return (
      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
        {rows.map(m => {
          const preset = PROVIDER_MAP.get(m.provider);
          const isTesting = testingIds.has(m.id);
          const test = testResults[m.id];

          return (
            <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 hover:bg-slate-50/70">
              <div className="flex min-w-0 items-center gap-3">
                {showProviderBadge ? (
                  <span
                    className={`flex size-8 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold ${
                      preset?.badgeColor ?? 'bg-slate-600 text-white'
                    }`}>
                    {preset?.shortLabel ?? m.provider.slice(0, 2).toUpperCase()}
                  </span>
                ) : null}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-semibold text-slate-900">{m.name}</span>
                    {m.isDefault ? (
                      <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                        默认模型
                      </span>
                    ) : null}
                    {!m.hasApiKey ? (
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                        未配置 Key
                      </span>
                    ) : null}
                    {test ? (
                      test.ok ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                          <CheckCircle2 className="size-3" />
                          已连通 {test.latencyMs ? `· ${test.latencyMs}ms` : ''}
                        </span>
                      ) : (
                        <span
                          title={test.error}
                          className="inline-flex max-w-xs items-center gap-1 truncate rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                          <XCircle className="size-3 shrink-0" />
                          <span className="truncate">{test.error || '连通失败'}</span>
                        </span>
                      )
                    ) : null}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">
                      {m.modelId}
                    </code>
                    {showProviderBadge ? <span>{preset?.label ?? m.provider}</span> : null}
                    <span className="font-mono text-[11px] text-slate-400">Key: {m.apiKey}</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700"
                  title={`上游单价：输入 ¥${m.inputPricePer1M}/1M · 输出 ¥${m.outputPricePer1M}/1M · 倍率 ${m.markupMultiplier}x · 保底 ${m.creditCost} 积分`}>
                  ¥{m.inputPricePer1M}/¥{m.outputPricePer1M} · {m.markupMultiplier}x（保底 {m.creditCost} 分）
                </span>
                <Link
                  href={`/credits?tab=models&modelConfigId=${encodeURIComponent(m.id)}`}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100">
                  使用流水
                </Link>
                <button
                  type="button"
                  disabled={isTesting}
                  onClick={() => void testModel(m.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  title="发送最小请求验证模型可用性">
                  {isTesting ? <Loader2 className="size-3.5 animate-spin" /> : <Play className="size-3" />}
                  测试
                </button>
                {!m.isDefault ? (
                  <button
                    type="button"
                    onClick={() => void patchModel(m.id, { isDefault: true })}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-100">
                    设为默认
                  </button>
                ) : null}
                <button
                  type="button"
                  role="switch"
                  aria-checked={m.enabled}
                  onClick={() => void patchModel(m.id, { enabled: !m.enabled })}
                  title={m.enabled ? '点击停用' : '点击启用'}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    m.enabled ? 'bg-emerald-500' : 'bg-slate-300'
                  }`}>
                  <span
                    className={`inline-block size-3.5 rounded-full bg-white shadow-xs transition-transform ${
                      m.enabled ? 'translate-x-4.5' : 'translate-x-1'
                    }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditing({ ...m });
                    setEditApiKey('');
                  }}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                  title="编辑模型">
                  <Pencil className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void removeModel(m.id)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  title="删除模型">
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">模型管理</h1>
          <p className="mt-1 text-sm text-slate-500">
            选择服务商并填写 API Key，一键拉取远程模型列表并勾选启用；API Key 仅保存在服务端，客户端自动同步可用模型
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span className="rounded-full bg-slate-100 px-3 py-1 font-medium text-slate-700">
            已配置 {models.length} 个 · 启用中 {models.filter(m => m.enabled).length} 个
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        {/* Left Provider Sidebar */}
        <aside className="w-full shrink-0 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs lg:sticky lg:top-6 lg:w-64">
          <button
            type="button"
            onClick={() => selectTab('all')}
            className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
              activeTab === 'all' ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-100'
            }`}>
            <span className="flex items-center gap-2.5">
              <Cpu className="size-4" />
              <span>全部已添加模型</span>
            </span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
              {models.length}
            </span>
          </button>

          <div className="my-2 border-t border-slate-100 px-2 pt-2 text-[11px] font-medium text-slate-400">
            选择服务商接入
          </div>

          <div className="flex flex-col gap-0.5">
            {PROVIDER_PRESETS.map(p => {
              const count = countByProvider.get(p.id) ?? 0;
              const active = activeTab === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => selectTab(p.id)}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm transition-colors ${
                    active ? 'bg-blue-50 font-medium text-blue-700' : 'text-slate-700 hover:bg-slate-50'
                  }`}>
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex size-6 shrink-0 items-center justify-center rounded-md text-[10px] font-bold ${p.badgeColor}`}>
                      {p.shortLabel}
                    </span>
                    <span className="truncate">{p.label}</span>
                  </span>
                  {count > 0 ? (
                    <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                      <span className="size-1.5 rounded-full bg-emerald-500" />
                      {count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right Main Panel */}
        <div className="min-w-0 flex-1 space-y-5">
          {activeTab === 'all' ? (
            <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-72 max-w-full">
                  <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-slate-400" />
                  <input
                    value={allSearch}
                    onChange={e => setAllSearch(e.target.value)}
                    placeholder="搜索模型名称、Model ID 或服务商…"
                    className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => selectTab('deepseek')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700">
                  <Plus className="size-4" />
                  添加新模型
                </button>
              </div>
              {renderModelList(filteredAllModels, true)}
            </section>
          ) : activePreset ? (
            <>
              {/* Provider API Configuration Card */}
              <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-3">
                    <span
                      className={`flex size-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold ${activePreset.badgeColor}`}>
                      {activePreset.shortLabel}
                    </span>
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">{activePreset.label}</h2>
                      <p className="text-xs text-slate-500">{activePreset.description}</p>
                    </div>
                  </div>
                  <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs text-slate-500">
                    控制台：{activePreset.keyHint}
                  </span>
                </div>

                {feedback ? (
                  <div
                    className={`rounded-lg border px-4 py-2.5 text-sm ${
                      feedback.tone === 'ok'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-rose-200 bg-rose-50 text-rose-800'
                    }`}>
                    {feedback.text}
                  </div>
                ) : null}

                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-medium text-slate-700">API Key</label>
                      {donorModel ? (
                        <span className="text-[11px] text-emerald-600">已有保存密钥，留空自动复用</span>
                      ) : null}
                    </div>
                    <div className="relative mt-1">
                      <input
                        type={showKey ? 'text' : 'password'}
                        value={apiKey}
                        onChange={e => setApiKey(e.target.value)}
                        placeholder={donorModel ? `已配置 (${donorModel.apiKey})，输入新密钥可覆盖` : '输入服务商 API Key (sk-...)'}
                        className="w-full rounded-lg border border-slate-300 py-2 pl-3 pr-9 font-mono text-sm focus:border-blue-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowKey(s => !s)}
                        className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
                        title={showKey ? '隐藏密钥' : '显示密钥'}>
                        {showKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-medium text-slate-700">API 接口地址（Base URL）</label>
                      {activePreset.defaultBaseUrl && baseUrl !== activePreset.defaultBaseUrl ? (
                        <button
                          type="button"
                          onClick={() => setBaseUrl(activePreset.defaultBaseUrl)}
                          className="text-[11px] text-blue-600 hover:underline">
                          恢复默认
                        </button>
                      ) : null}
                    </div>
                    <input
                      value={baseUrl}
                      onChange={e => setBaseUrl(e.target.value)}
                      placeholder={activePreset.defaultBaseUrl || 'https://your-api-host/v1'}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-medium text-slate-600">新模型默认扣积分</label>
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      value={defaultCost}
                      onChange={e => {
                        setDefaultCost(e.target.value);
                        setManualCost(e.target.value);
                      }}
                      className="w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                    />
                    <span className="text-xs text-slate-500">积分 / 次</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {providerModels.length > 0 && apiKey.trim() ? (
                      <button
                        type="button"
                        onClick={() => void syncProviderKey()}
                        className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                        同步更新已有模型密钥
                      </button>
                    ) : null}
                    <button
                      type="button"
                      disabled={discovering}
                      onClick={() => void discoverModels()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-blue-700 disabled:opacity-50">
                      {discovering ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
                      {discovering ? '正在拉取模型列表…' : '获取模型列表'}
                    </button>
                  </div>
                </div>

                {discoverError ? (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
                    {discoverError}
                  </div>
                ) : null}

                {/* Discovered Remote Models Picker */}
                {discovered.length > 0 ? (
                  <div className="space-y-3 rounded-xl border border-blue-100 bg-slate-50/70 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Sparkles className="size-4 text-blue-600" />
                        <span className="text-sm font-semibold text-slate-900">
                          远程模型列表（共 {discoverMeta?.total ?? discovered.length} 个
                          {discoverMeta?.latencyMs ? ` · ${discoverMeta.latencyMs}ms` : ''}）
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {selectableFiltered.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (selectedIds.size === selectableFiltered.length) {
                                setSelectedIds(new Set());
                              } else {
                                setSelectedIds(new Set(selectableFiltered.map(m => m.id)));
                              }
                            }}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-100">
                            {selectedIds.size === selectableFiltered.length && selectableFiltered.length > 0
                              ? '取消全选'
                              : `全选当前 (${selectableFiltered.length})`}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          disabled={batchAdding || selectedIds.size === 0}
                          onClick={() =>
                            void addDiscoveredModels(discovered.filter(m => selectedIds.has(m.id)))
                          }
                          className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-40">
                          <Plus className="size-3.5" />
                          批量添加已选 ({selectedIds.size})
                        </button>
                      </div>
                    </div>

                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-slate-400" />
                      <input
                        value={discoverQuery}
                        onChange={e => setDiscoverQuery(e.target.value)}
                        placeholder={`搜索模型 ID，例如：${activePreset.placeholderModel}…`}
                        className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm"
                      />
                    </div>

                    <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 bg-white">
                      {filteredDiscovered.length === 0 ? (
                        <div className="py-6 text-center text-xs text-slate-400">没有匹配的模型</div>
                      ) : (
                        filteredDiscovered.map(item => {
                          const alreadyAdded = addedModelIds.has(item.id);
                          const checked = selectedIds.has(item.id);
                          return (
                            <div
                              key={item.id}
                              className="flex items-center justify-between gap-3 px-3 py-2 text-sm hover:bg-slate-50">
                              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                                <input
                                  type="checkbox"
                                  disabled={alreadyAdded}
                                  checked={checked || alreadyAdded}
                                  onChange={() => toggleSelect(item.id)}
                                  className="size-4 rounded border-slate-300 accent-blue-600"
                                />
                                <div className="min-w-0">
                                  <div className="truncate font-medium text-slate-800">{item.name}</div>
                                  <div className="truncate font-mono text-xs text-slate-500">{item.id}</div>
                                </div>
                              </label>
                              {alreadyAdded ? (
                                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                                  <Check className="size-3" />
                                  已添加
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={batchAdding}
                                  onClick={() => void addDiscoveredModels([item])}
                                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100">
                                  <Plus className="size-3.5" />
                                  添加
                                </button>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                ) : null}

                {/* Manual Add Bar */}
                <form
                  onSubmit={manualAddModel}
                  className="flex flex-wrap items-end gap-2.5 border-t border-slate-100 pt-4">
                  <div className="min-w-44 flex-1">
                    <label className="block text-xs text-slate-500">手动输入模型 ID</label>
                    <input
                      required
                      value={manualModelId}
                      onChange={e => setManualModelId(e.target.value)}
                      placeholder={`例如：${activePreset.placeholderModel}`}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm"
                    />
                  </div>
                  <div className="min-w-40 flex-1">
                    <label className="block text-xs text-slate-500">展示名称（可选）</label>
                    <input
                      value={manualName}
                      onChange={e => setManualName(e.target.value)}
                      placeholder="留空默认使用模型 ID"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div className="w-24">
                    <label className="block text-xs text-slate-500">扣积分</label>
                    <input
                      type="number"
                      min={0}
                      value={manualCost}
                      onChange={e => setManualCost(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={batchAdding}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50">
                    <Plus className="size-3.5" />
                    手动添加
                  </button>
                </form>
              </section>

              {/* Configured Models for Current Provider */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-800">
                    {activePreset.label} · 已添加模型（{providerModels.length}）
                  </h3>
                </div>
                {renderModelList(providerModels, false)}
              </section>
            </>
          ) : null}
        </div>
      </div>

      {/* Edit Modal */}
      {editing ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={saveEdit} className="w-full max-w-md space-y-4 rounded-xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold">编辑模型 · {editing.name}</h2>
            <div>
              <label className="block text-xs font-medium text-slate-600">展示名称</label>
              <input
                required
                value={editing.name}
                onChange={e => setEditing({ ...editing, name: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600">服务商</label>
                <select
                  value={editing.provider}
                  onChange={e => setEditing({ ...editing, provider: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                  {PROVIDER_PRESETS.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">保底扣积分（无 usage 时）</label>
                <input
                  type="number"
                  min={0}
                  value={editing.creditCost}
                  onChange={e => setEditing({ ...editing, creditCost: Number(e.target.value) || 0 })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-slate-600">输入成本（元 / 1M tokens）</label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  value={editing.inputPricePer1M}
                  onChange={e => setEditing({ ...editing, inputPricePer1M: Number(e.target.value) || 0 })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">输出成本（元 / 1M tokens）</label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  value={editing.outputPricePer1M}
                  onChange={e => setEditing({ ...editing, outputPricePer1M: Number(e.target.value) || 0 })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">计费倍率（如 2.0x）</label>
                <input
                  type="number"
                  step="0.1"
                  min={0.1}
                  value={editing.markupMultiplier}
                  onChange={e => setEditing({ ...editing, markupMultiplier: Number(e.target.value) || 2 })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">模型 ID</label>
              <input
                required
                value={editing.modelId}
                onChange={e => setEditing({ ...editing, modelId: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">接口地址 Base URL</label>
              <input
                value={editing.baseUrl}
                onChange={e => setEditing({ ...editing, baseUrl: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">重置 API Key（留空保持不变）</label>
              <input
                type="password"
                value={editApiKey}
                onChange={e => setEditApiKey(e.target.value)}
                placeholder="输入新密钥以覆盖"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700">
                取消
              </button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
                保存修改
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
